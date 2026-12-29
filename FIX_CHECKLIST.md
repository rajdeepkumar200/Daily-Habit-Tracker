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
