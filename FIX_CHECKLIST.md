# Habitency fix checklist (29 Dec 2026)

Live site: https://habitency.vercel.app (found in AndroidManifest deep link)

## Root causes found
1. **Android never updates** — Capacitor bundles the web build into the APK;
   Vercel deploys don't reach installed apps. The native `UpdateInstaller`
   plugin existed but nothing in JS ever called it, `public/app-update.json`
   was missing (live URL returned the SPA HTML), and the manifest lacked
   `REQUEST_INSTALL_PACKAGES`.
2. **Google sign-in on Android unreachable** — the "Continue with Google"
   button was hidden on native (`!Capacitor.isNativePlatform()` in
   `src/pages/Auth.tsx`), so the native plugin path could never be tapped.
   Also `android/app/google-services.json` is missing.
3. **Google sign-in on web** — popup only, no redirect fallback, raw errors.

## Fixed in code (this change, not yet pushed/deployed)
- `public/app-update.json` created (versionCode 5 / 3.0.0 / habitency.apk URL).
- `src/lib/appUpdate.ts`: on Android launch, checks the live manifest and
  offers download+install when a higher versionCode exists; wired in App.tsx.
- `AndroidManifest.xml`: added `REQUEST_INSTALL_PACKAGES`.
- Auth page: Google button now shows on Android too; APK-button fetch
  validates JSON instead of choking on SPA HTML.
- AuthContext: popup-blocked → redirect fallback; actionable error messages
  with Firebase error code; native no-ID-token error explains SHA-1 cause.
- `main.tsx`: SW `onNeedRefresh` reloads on new deploy + hourly update poll.

## Only RAJDEEP's accounts can do these
### Firebase Console (console.firebase.google.com → your project)
1. Authentication → Settings → Authorized domains: ensure
   `habitency.vercel.app` is listed (plus `habitency.info` /
   `habitency.online` only if you renew + use them — they expire 9 Jan 2027).
2. Authentication → Sign-in method: Google provider enabled.
3. Project settings → Your apps → Android app `com.truelytech.habitency`:
   - If the Android app isn't registered, add it with that package name.
   - Add the signing SHA-1 fingerprint (debug and/or release keystore —
     whichever signs the APK you install). Get it in Android Studio:
     Gradle panel → app → Tasks → android → signingReport, or
     `keytool -list -v -keystore <keystore>`.
   - Download `google-services.json` and place it at
     `android/app/google-services.json` (currently missing).
   Without the SHA-1 + google-services.json, native Google sign-in fails
   even with the button visible.

### Vercel (vercel.com → Habitency project)
4. Settings → Environment Variables: confirm all `VITE_FIREBASE_*` values
   exist for Production (API key, auth domain, project ID, storage bucket,
   messaging sender ID, app ID — from Firebase Project settings → Web app).
   The repo has no `.env`; if these were never set, the deployed app shows
   "Firebase is not configured" and auth cannot work at all.
5. After pushing these fixes, confirm a new Production deployment succeeds.

### Rebuilding the Android APK (no Java/Android SDK on the Muse VM)
6. On your machine: `npm install && npm run android:sync`, open the
   `android/` folder in Android Studio, let Gradle sync, then
   Build → Generate App Bundles or APKs → Generate APKs.
   - Before building a release you want installed apps to pick up, bump
     versionCode/versionName in `android/app/build.gradle`,
     `src/lib/appUpdate.ts` (CURRENT_VERSION_CODE) and
     `public/app-update.json` — all three together.
   - Copy the built APK over `public/habitency.apk`, commit + push; Vercel
     serves it and installed apps (with this fix) prompt to update.
   - Note: apps already installed from the OLD APK don't have the update
     checker — install this fixed build once manually; updates work after.

## Still to confirm from RAJDEEP
- Google sign-in fails on BOTH web and Android (confirmed 29 Dec 2026);
  exact error text still unknown — the fixed build now shows the Firebase
  error code in the toast, which will pin it down.
- Whether Vercel env vars are set (item 4) — decides if web auth is a
  domain issue or a missing-config issue.

## Google sign-in robustness (30 Dec 2026, local, not committed)
Code-side causes fixed:
- Redirect-return errors were console-only (silent failure) → now shown as a toast via `authNotice` in AuthContext/Auth.
- Loading spinner could stick after Google tap → always reset in `finally` (Auth page + GoogleSignInButton); buttons are `type="button"`.
- Installed PWA / mobile web now use full-page redirect directly (popups unreliable there); desktop keeps popup with redirect fallback on popup-blocked.
- In-app browsers (Instagram/WhatsApp/Facebook/etc. webviews): Google blocks OAuth there — app now detects and tells the user to open habitency.vercel.app in Chrome instead of failing silently.
- Every Firebase + native plugin error code mapped to a visible actionable message (incl. Android DEVELOPER_ERROR 10 / 12500 / 12501).
- Native: GoogleAuth.initialize() also called in the sign-in path (App.tsx init was async + silent on failure); capacitor.config.ts now sets `serverClientId` (web client ID, same as strings.xml `server_client_id`, already present).
- Service worker navigate-fallback denylist now excludes `/__/auth/` and `/auth/`.
- vercel.json: added `/__/auth/:path*` → `https://habitency-fc3fe.firebaseapp.com/__/auth/:path*` rewrite + CSP `frame-src 'self'`. This is INERT until authDomain is switched (below); it enables same-origin auth handler, which fixes third-party-cookie/storage-partitioning breakage of redirect sign-in.

### RAJDEEP's steps to finish Google sign-in
Web (optional but recommended, after deploying the rewrite):
1. Deploy, then in Vercel set `VITE_FIREBASE_AUTH_DOMAIN=habitency.vercel.app` (Production) and redeploy. `habitency.vercel.app` is already an authorized domain in Firebase. Test Google sign-in on desktop + phone + installed PWA. If anything breaks, revert the env var to `habitency-fc3fe.firebaseapp.com` and redeploy.
   - Note: users sign in per-domain; switching authDomain does not delete accounts/data (same Firebase project/UIDs).
Android (required — cannot be done from the VM, no Android SDK):
2. Firebase Console → Project settings → Your apps → Android `com.truelytech.habitency` → download `google-services.json` → place at `android/app/google-services.json`. Do NOT hand-write this file: it contains the Android OAuth client ID, which only Firebase knows. (Correct signing SHA-1 `F4:10:99:ED:1A:75:3A:8C:E2:5A:6A:88:D9:E3:42:C6:BF:F5:A5:F1` was added to Firebase 30 Dec 2026.)
3. Bump together: `android/app/build.gradle` versionCode 5→6 / versionName, `src/lib/appUpdate.ts` CURRENT_VERSION_CODE, `public/app-update.json`.
4. `npm install && npm run build && npx cap sync android`, open `android/` in Android Studio, Build → Generate APKs (signed with the SAME keystore as the shipped APK — its SHA-1 is the one above; a different keystore = different SHA-1 = sign-in fails again and update install is rejected).
5. Install the new APK once manually on the phone, test Continue with Google, then copy APK over `public/habitency.apk` for future self-updates.
Still useful: screenshot/exact error text from his failing attempt (the toast now shows the code).
