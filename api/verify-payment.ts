// Verifies a Razorpay payment and grants premium server-side.
// Checks, in order: Firebase auth -> signature -> order (amount, currency,
// uid binding) -> payment (amount, currency, captured, order match) ->
// idempotency (payments/{payment_id} create-only) -> entitlement write
// users/{uid}/settings/entitlement (client read-only via firestore.rules).
// Fails closed if Razorpay/Firestore env vars are missing.
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  applyCors,
  fieldString,
  firestoreConfigured,
  firestoreCreateDoc,
  firestoreGetDoc,
  firestoreUpsertDoc,
  PREMIUM_AMOUNT_PAISE,
  PREMIUM_CURRENCY,
  razorpayApi,
  razorpayCreds,
  requireFirebaseUser,
  verifyRazorpaySignature,
} from './_payment.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!applyCors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!razorpayCreds() || !firestoreConfigured()) {
    console.error('Payment verification not configured (Razorpay/Firestore env missing)');
    return res.status(500).json({ success: false, error: 'Payment verification not configured' });
  }

  const user = await requireFirebaseUser(req);
  if (!user) return res.status(401).json({ success: false, error: 'Sign in required' });

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body ?? {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ success: false, error: 'Missing required payment data' });
  }
  if (!verifyRazorpaySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
    return res.status(400).json({ success: false, error: 'Invalid payment signature' });
  }

  try {
    const orderRes = await razorpayApi(`/orders/${encodeURIComponent(razorpay_order_id)}`);
    const order = orderRes.json;
    if (
      orderRes.status !== 200 ||
      order.amount !== PREMIUM_AMOUNT_PAISE ||
      order.currency !== PREMIUM_CURRENCY ||
      order.notes?.uid !== user.uid ||
      order.notes?.product !== 'habitency-premium'
    ) {
      return res.status(400).json({ success: false, error: 'Order does not match premium purchase' });
    }

    const payRes = await razorpayApi(`/payments/${encodeURIComponent(razorpay_payment_id)}`);
    const payment = payRes.json;
    if (
      payRes.status !== 200 ||
      payment.order_id !== razorpay_order_id ||
      payment.amount !== PREMIUM_AMOUNT_PAISE ||
      payment.currency !== PREMIUM_CURRENCY ||
      payment.status !== 'captured'
    ) {
      return res.status(400).json({ success: false, error: 'Payment not captured for full amount' });
    }

    // Idempotency / anti-replay: one payment_id grants premium exactly once,
    // to exactly one uid. Create-only write is the atomic guard.
    const claim = await firestoreCreateDoc(`payments/${razorpay_payment_id}`, {
      uid: user.uid,
      orderId: razorpay_order_id,
      amount: PREMIUM_AMOUNT_PAISE,
      currency: PREMIUM_CURRENCY,
      claimedAt: Date.now(),
    });
    if (claim.status === 409) {
      const existing = await firestoreGetDoc(`payments/${razorpay_payment_id}`);
      if (fieldString(existing.json, 'uid') !== user.uid) {
        return res.status(409).json({ success: false, error: 'Payment already used by another account' });
      }
    } else if (claim.status < 200 || claim.status >= 300) {
      console.error('Payment claim write failed:', claim.status);
      return res.status(502).json({ success: false, error: 'Could not record payment' });
    }

    const grant = await firestoreUpsertDoc(`users/${user.uid}/settings/entitlement`, {
      paid: true,
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id,
      amount: PREMIUM_AMOUNT_PAISE,
      currency: PREMIUM_CURRENCY,
      paidAt: Date.now(),
    });
    if (grant.status < 200 || grant.status >= 300) {
      console.error('Entitlement write failed:', grant.status);
      return res.status(502).json({ success: false, error: 'Could not grant premium' });
    }

    return res.status(200).json({ success: true, payment_id: razorpay_payment_id });
  } catch (error) {
    console.error('Payment verification error:', error);
    return res.status(500).json({ success: false, error: 'Internal server error during verification' });
  }
}
