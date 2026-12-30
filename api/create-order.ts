// Creates a Razorpay order with the FIXED server-side premium amount.
// The client never sets the amount; it only opens checkout with order_id.
// Authenticated: order notes bind the order to the Firebase uid.
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  applyCors,
  PREMIUM_AMOUNT_PAISE,
  PREMIUM_CURRENCY,
  razorpayApi,
  firestoreConfigured,
  razorpayCreds,
  requireFirebaseUser,
} from './_payment.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!applyCors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!razorpayCreds() || !firestoreConfigured()) {
    return res.status(500).json({ success: false, error: 'Payments not configured' });
  }

  const user = await requireFirebaseUser(req);
  if (!user) return res.status(401).json({ success: false, error: 'Sign in required' });

  try {
    const { status, json } = await razorpayApi('/orders', {
      method: 'POST',
      body: {
        amount: PREMIUM_AMOUNT_PAISE,
        currency: PREMIUM_CURRENCY,
        receipt: `premium_${user.uid}`.slice(0, 40),
        notes: { uid: user.uid, product: 'habitency-premium' },
      },
    });
    if (status < 200 || status >= 300 || !json.id) {
      console.error('Razorpay order creation failed:', status, json?.error?.description);
      return res.status(502).json({ success: false, error: 'Could not create order' });
    }
    return res.status(200).json({
      success: true,
      order_id: json.id,
      amount: json.amount,
      currency: json.currency,
    });
  } catch (error) {
    console.error('Create order error:', error);
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
}
