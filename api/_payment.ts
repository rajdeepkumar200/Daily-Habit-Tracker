// Shared helpers for payment endpoints. Underscore prefix = not a Vercel route.
// No new dependencies: Razorpay + Firebase are called over REST with fetch,
// and the Firestore write uses a service-account OAuth token (JWT signed
// with node:crypto). Everything fails closed when env vars are missing.
import { createHmac, createSign, timingSafeEqual } from 'crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';

export const PREMIUM_AMOUNT_PAISE = 25000; // ₹250 — server-side source of truth
export const PREMIUM_CURRENCY = 'INR';

const ALLOWED_ORIGINS = new Set([
  'https://habitency.vercel.app',
  'https://www.habitency.online',
  'https://habitency.online',
]);

/** Restrictive CORS: only RAJDEEP's own domains. Returns false if preflight handled. */
export function applyCors(req: VercelRequest, res: VercelResponse): boolean {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return false;
  }
  return true;
}

export function razorpayCreds(): { keyId: string; keySecret: string } | null {
  const keyId = process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  return keyId && keySecret ? { keyId, keySecret } : null;
}

export async function razorpayApi(
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<{ status: number; json: any }> {
  const creds = razorpayCreds();
  if (!creds) throw new Error('RAZORPAY_NOT_CONFIGURED');
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: init.method ?? 'GET',
    headers: {
      Authorization:
        'Basic ' + Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64'),
      'Content-Type': 'application/json',
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

/**
 * Verify a Firebase ID token server-side via Identity Toolkit (Google
 * validates signature/expiry/revocation). Returns uid + email, or null.
 * Needs FIREBASE_API_KEY (falls back to the public VITE_FIREBASE_API_KEY).
 */
export async function requireFirebaseUser(
  req: VercelRequest
): Promise<{ uid: string; email?: string } | null> {
  const auth = req.headers.authorization;
  const idToken = auth?.startsWith('Bearer ') ? auth.slice(7) : null;
  const apiKey = process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY;
  if (!idToken || !apiKey) return null;
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!res.ok) return null;
  const json: any = await res.json().catch(() => null);
  const user = json?.users?.[0];
  return user?.localId ? { uid: user.localId, email: user.email } : null;
}

export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string
): boolean {
  const creds = razorpayCreds();
  if (!creds || !/^[0-9a-f]+$/i.test(signature)) return false;
  const expected = createHmac('sha256', creds.keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest();
  const given = Buffer.from(signature, 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// --- Firestore (service account) -------------------------------------------

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

function serviceAccount(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  try {
    const sa = JSON.parse(raw);
    return sa.project_id && sa.client_email && sa.private_key ? sa : null;
  } catch {
    return null;
  }
}

export function firestoreConfigured(): boolean {
  return serviceAccount() !== null;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

async function firestoreAccessToken(sa: ServiceAccount): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.token;
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
  });
  if (!res.ok) throw new Error('FIRESTORE_AUTH_FAILED');
  const json: any = await res.json();
  cachedToken = { token: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
  return cachedToken.token;
}

function firestoreFields(data: Record<string, string | number | boolean>) {
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    fields[k] =
      typeof v === 'boolean'
        ? { booleanValue: v }
        : typeof v === 'number'
          ? { integerValue: String(v) }
          : { stringValue: v };
  }
  return fields;
}

async function firestoreRequest(
  method: string,
  docPath: string,
  body?: unknown,
  query = ''
): Promise<{ status: number; json: any }> {
  const sa = serviceAccount();
  if (!sa) throw new Error('FIRESTORE_NOT_CONFIGURED');
  const token = await firestoreAccessToken(sa);
  const url =
    `https://firestore.googleapis.com/v1/projects/${sa.project_id}` +
    `/databases/(default)/documents/${docPath}${query}`;
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

/** Create-only write (fails with 409 if doc exists) — the idempotency guard. */
export async function firestoreCreateDoc(
  docPath: string,
  data: Record<string, string | number | boolean>
): Promise<{ status: number; json: any }> {
  return firestoreRequest(
    'PATCH',
    docPath,
    { fields: firestoreFields(data) },
    '?currentDocument.exists=false'
  );
}

export async function firestoreGetDoc(docPath: string) {
  return firestoreRequest('GET', docPath);
}

/** Upsert (merge via updateMask) — used for the entitlement doc. */
export async function firestoreUpsertDoc(
  docPath: string,
  data: Record<string, string | number | boolean>
) {
  const mask = Object.keys(data)
    .map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
    .join('&');
  return firestoreRequest('PATCH', docPath, { fields: firestoreFields(data) }, `?${mask}`);
}

export function fieldString(doc: any, key: string): string | undefined {
  return doc?.fields?.[key]?.stringValue;
}
