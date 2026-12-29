# Payment + headers security fix — setup before deploy

Local only (30 Dec 2026). Nothing committed/pushed/deployed. Do these steps
BEFORE deploying, or payments will fail closed (by design):

## 1. Vercel environment variables (Project → Settings → Environment Variables)
Already present (per audit): `RAZORPAY_KEY_SECRET`, `VITE_RAZORPAY_KEY_ID`,
`VITE_FIREBASE_*`. Add:
- `FIREBASE_SERVICE_ACCOUNT` — full JSON of a Firebase service-account key
  (Firebase Console → Project settings → Service accounts → Generate new
  private key). Paste the whole JSON as the value. Server-only, never `VITE_`.
- Optional: `RAZORPAY_KEY_ID` (falls back to `VITE_RAZORPAY_KEY_ID`),
  `FIREBASE_API_KEY` (falls back to `VITE_FIREBASE_API_KEY`).

## 2. Firestore rules
Deploy the new `firestore.rules` (Firebase Console → Firestore → Rules →
paste → Publish, or `firebase deploy --only firestore:rules`).
This makes `users/{uid}/settings/entitlement` client read-only,
`trialStart` create-only, adds shape/size validation, and locks
`payments/{paymentId}` to the server. Deploy rules BEFORE/with the code:
old code + new rules still works (old writes match the validated shapes);
new code + old rules would let clients forge entitlement.

## 3. Existing paid users (migration)
Premium no longer comes from localStorage, so anyone who paid before will
show as unpaid until granted. For each genuinely-paid user (check Razorpay
dashboard payments), in Firebase Console → Firestore, create document
`users/{their-uid}/settings/entitlement` with fields:
`paid: true` (boolean), `paymentId: "pay_..."`, `paidAt: <ms epoch>`.
RAJDEEP's own account stays premium via the owner-email whitelist.

## 4. Test in Razorpay test mode first
Use test keys, pay ₹250 test checkout, confirm: order created server-side,
entitlement doc appears, premium unlocks on a second device/browser,
replaying the same payment on another account is rejected (409).

## Notes
- CSP in `vercel.json` pins the inline script in `index.html` by SHA-256
  hash. If that inline script changes, recompute the hash or the fallback
  message script will be blocked (app itself still loads).
- `frame-ancestors 'none'` + `X-Frame-Options: DENY`: the app cannot be
  iframed anywhere. Nothing in the app embeds it, so this is safe.
- If deployed WITHOUT `FIREBASE_SERVICE_ACCOUNT`: create-order works,
  verify-payment returns 500 and nobody gets premium from new payments
  (fail-closed), existing entitlement docs still read fine.
