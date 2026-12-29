# Habitency Security Audit — 30 Dec 2026

Defensive, read-only audit of RAJDEEP's own assets only:
`habitency.vercel.app`, `www.habitency.online`, repo `~/workspace/habitify`,
Firebase project `habitency-fc3fe`. No exploitation, no changes made.

**PentAGI note:** PentAGI (vxcontrol/pentagi) could not be run here — this VM
has no Docker and ~7.8 GiB RAM; PentAGI needs Docker (it spawns agent/tool
containers), an LLM provider API key (OpenAI/Anthropic/Gemini/Ollama etc.,
paid per token for cloud providers), and typically 8–16 GB+ RAM / a VPS or
his own machine with Docker Desktop. To run it later: install Docker on his
machine/VPS, clone the repo, configure an LLM provider key in `.env`,
`docker compose up`, and point it ONLY at systems he owns or is authorized
to test (habitency domains, a local/lab copy). This audit below covers the
same ground manually for a Firebase+Vercel SPA, which is where his actual
risk lives.

---

## HIGH

### H1. Premium is a localStorage flag — trivially bypassable
`src/hooks/useEntitlement.ts:47` — `readIsPaid()` returns
`localStorage.getItem('habitex_isPaid') === '1'`. Anyone can open DevTools,
set `habitex_isPaid=1`, reload, and get premium free. Trial start
(`habitex_firstRunAt`) is equally editable; clearing storage restarts the
7-day trial (cloud `settings/trialStart` sync mitigates trial reset only
for signed-in users who already synced).
**Fix:** store entitlement server-side: on verified payment, write
`users/{uid}/settings/entitlement {paid:true, paymentId, paidAt}` via a
server function (Admin SDK / custom claim), and have Firestore rules make
that doc read-only for the client. Client reads it; localStorage becomes a
cache, never the source of truth.

### H2. Razorpay amount is client-set and never verified server-side
`src/components/PaywallPage.tsx:96` — checkout opens with `amount: 25000`
(₹250) and **no `order_id`** created server-side. `api/verify-payment.ts`
only checks the HMAC signature over `payment_id` (or `order_id|payment_id`
if supplied); it never fetches the payment from Razorpay to confirm amount,
currency, status, or that it belongs to this user/product. A user can pay
₹1 (edit amount in DevTools) and verification still succeeds. The same
`payment_id`+signature can also be replayed forever on any device/account
to unlock premium (no record of consumed payments).
**Fix:** create a Razorpay Order server-side with fixed amount, pass
`order_id` to checkout; in verify, fetch payment/order from Razorpay API,
assert `amount == 25000 && currency == 'INR' && status == 'captured'`,
record payment_id as consumed against the uid, and require Firebase ID
token auth on the endpoint.

### H3. `api/verify-payment.ts` is unauthenticated with wildcard CORS
`Access-Control-Allow-Origin: *` together with
`Access-Control-Allow-Credentials: true`, all methods allowed, no auth, no
rate limiting. It's an oracle anyone can call; combined with H2 replay,
one leaked/shared payment signature unlocks premium for everyone.
**Fix:** restrict CORS to `https://habitency.vercel.app` and
`https://www.habitency.online`, require Firebase ID token, rate-limit.

---

## MEDIUM

### M1. No security headers beyond HSTS
Live responses (both domains, 30 Dec 2026): only
`Strict-Transport-Security: max-age=63072000` (vercel.app adds
`includeSubDomains; preload`; habitency.online does not). Missing:
`Content-Security-Policy`, `X-Frame-Options`/`frame-ancestors`
(clickjacking — the app, incl. paywall, can be iframed),
`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`.
`vercel.json` sets only cache/content-type headers. Also
`Access-Control-Allow-Origin: *` on HTML/assets (Vercel default).
**Fix:** add a `headers` block in `vercel.json` (note: legacy `routes`
may need migrating to `headers`/`rewrites`): CSP allowing self +
`checkout.razorpay.com`, Firebase/Google auth domains, fonts; 
`frame-ancestors 'none'` (or `'self'`), `nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin`,
`Permissions-Policy: camera=(), microphone=(), geolocation=()`.

### M2. Firestore rules: good isolation, no shape/size validation
`firestore.rules` correctly isolates `users/{userId}/{document=**}` to the
owner — no public read/write. But the owner can write arbitrary fields and
unbounded document sizes under their own tree (storage-cost abuse), and can
tamper with `settings/trialStart` (write-once is client-enforced only).
Journal/reminders are private to the owner — good.
**Fix:** add per-collection field/size validation; make `trialStart`
create-only (`allow update: if false` once set); entitlement doc (H1)
client-read-only.

### M3. Android self-update trusts manifest URL, no hash pinning
`src/lib/appUpdate.ts` fetches `app-update.json` over HTTPS and passes
`manifest.apkUrl` (any URL) to the native installer with no SHA-256 check.
Mitigating: Android refuses to update an installed app with a differently
signed APK, and the manifest is served from his Vercel project — so real
risk needs Vercel/GitHub compromise. Still, pin `apkUrl` host to
`habitency.vercel.app` and add a `sha256` field verified before install.

### M4. Auth surface: weak password floor + raw error leakage
`src/pages/Auth.tsx:48` password minimum is 6 characters (Firebase floor).
`AuthContext.tsx` returns raw Firebase errors to the UI (and `alert()`s
JSON on native, line 187), enabling account enumeration
(`auth/user-not-found` vs `auth/wrong-password` distinctions; note Firebase
email-enumeration protection may already collapse these — verify in
console). Email-link sign-in stores the email in localStorage
(`habitex_emailLinkSignInEmail`) — minor privacy residue on shared devices.
**Fix:** min 8–10 chars, map errors to generic messages, enable Firebase
email-enumeration protection + App Check.

### M5. Firebase authorized domains include a preview deployment
Authorized list includes
`habitency-gwe9qpke0-rajdeepkumar200s-projects.vercel.app` — any preview
deployment on that domain can complete OAuth. Low practical risk (his own
Vercel account), but prune stale preview domains; keep only
`habitency.vercel.app`, `www.habitency.online`, `habitency.online`,
localhost. Also enable **Firebase App Check** (reCAPTCHA/Play Integrity) —
currently nothing stops scripted abuse of Auth/Firestore quotas with the
public web config.

---

## LOW

- **L1. XSS sinks are mostly safe:** React escaping covers user data.
  `src/components/ui/chart.tsx:70` `dangerouslySetInnerHTML` builds CSS
  from chart config (developer-controlled). `src/main.tsx:45,59,77`
  interpolates error message/stack into `innerHTML` — an attacker who can
  trigger an error containing markup (e.g. via a crafted habit name in a
  stack) gets self-XSS only; still, use `textContent`.
- **L2. Razorpay checkout.js loaded without SRI** (`PaywallPage.tsx:133`) —
  normal for Razorpay (script updates), CSP (M1) is the compensating control.
- **L3. Android:** `android:allowBackup="true"` (device backup can extract
  WebView/localStorage incl. paid flag + email), `minifyEnabled false`,
  exported `BootReceiver` (protected system broadcasts only — acceptable),
  `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` + `REQUEST_INSTALL_PACKAGES`
  are sensitive permissions Play would scrutinize. Set `allowBackup=false`
  or backup rules excluding auth data.
- **L4. Owner email hardcoded in client** (`useEntitlement.ts` whitelist
  `rajdeepkumar200@gmail.com`, present in live bundle) — public info, but
  it advertises the admin account for phishing/credential stuffing. Move
  whitelist to a server-side claim when fixing H1.
- **L5. Verbose production logging:** entitlement/auth `console.log`s leak
  email, trial dates in console. Strip in prod build.
- **L6. `TTT/` folder:** an older duplicate app (18 tracked files) sits in
  the repo — dead code that may carry old config; remove.
- **L7. Dependencies:** `npm audit` could not run (registry policy blocks
  the audit endpoint from this VM) — run it on his machine/CI. Versions are
  reasonably current (React 18.3, Firebase 12.7, Vite 5.4, Capacitor 6);
  `@codetrix-studio/capacitor-google-auth@3.4.0-rc.4` is a release
  candidate — pin/monitor. Enable Dependabot on GitHub.

## INFO / GOOD

- **No real secrets exposed.** Live bundle (1.7 MB) contains exactly one
  `AIza…` key — the Firebase web apiKey, public by design (security =
  Firestore rules + authorized domains, both in decent shape) — and the
  Razorpay **key_id** (public). No private keys, no `RAZORPAY_KEY_SECRET`
  (server env only, `api/verify-payment.ts`), no source maps.
- **`VITE_GEMINI_API_KEY` is NOT in the live bundle** (zero `gemini`
  mentions; nothing in `src/` references it). It exists in Vercel env but
  is unused. Warning: any `VITE_`-prefixed key that code actually reads
  ships to every browser — if Gemini is added client-side later, proxy it
  through a server function instead, or restrict the key by HTTP referrer
  in Google Cloud console now as a precaution.
- Hardcoded Google OAuth client ID (`536614179434-…`, in `src/App.tsx`,
  `capacitor.config.ts`, `strings.xml`) is a public identifier, not a secret.
- `.env` not in repo; `.gitignore` covers env files and Android keystores;
  `.env.example` values are empty. `public/habitency.apk` is tracked and
  publicly downloadable by design (self-update), served `no-store` with
  correct content type; `app-update.json` likewise.
- TLS/HSTS good on both domains; apex redirects to `www`.
- Service worker precaches only static assets (js/css/html/icons/fonts),
  denylists APK/update JSON; no auth-page/API caching of user data.
  localStorage holds only UI prefs, trial/paid flags, notification IDs —
  no tokens (Firebase manages its own persistence).

---

## Top fixes in priority order

1. **Server-side entitlement + Razorpay order flow** (H1+H2+H3): fixed
   amount order created server-side, verify amount/status/uid, store paid
   state in Firestore (client-read-only), auth + CORS lockdown on the API.
   This is the only finding that directly loses money.
2. **Security headers in `vercel.json`** (M1): CSP, frame-ancestors,
   nosniff, referrer/permissions policy.
3. **Firebase hardening** (M5+M4): App Check, email-enumeration
   protection, prune preview authorized domain, stronger password floor,
   generic auth errors.
4. **Firestore rules validation** (M2): field/size limits, trialStart
   create-only.
5. **Update-flow pinning + Android backup off** (M3+L3), strip prod logs
   (L5), delete `TTT/` (L6), run `npm audit` + Dependabot (L7).
