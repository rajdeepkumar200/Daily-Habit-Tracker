# Habitency — Rork Build Package (iPhone SwiftUI + Android Kotlin)

Prepared 29 Dec 2026 from the actual Habitency codebase (`rajdeepkumar200/Daily-Habit-Tracker`,
live at habitency.vercel.app). Everything below describes what the app **actually does today** —
nothing invented. Items marked **[verify]** could not be confirmed from code and need your check
before/while building.

**How Rork works (so expectations are right):** Rork (rork.com) generates native SwiftUI (iPhone)
and Kotlin (Android) apps from a prompt and builds them in the cloud — no Mac, Xcode, or Android
Studio needed on your machine. The free plan is design/preview only; actually building and
publishing needs a paid plan (India Start plan ₹649/month, 40 credits, per Rork's docs).
Rork builds iOS and Android as **separate projects/codebases**, so this package gives you two
prompts that share one backend spec — paste the shared backend block into both.

---

## 0. Before you paste anything — prerequisites (your accounts only)

The native apps must reuse the **existing Firebase project** so web, Android, and iOS data sync
for the same user. That requires, in Firebase Console (console.firebase.google.com), in the same
project the website uses:

1. **iOS app registration** — Project settings → Add app → iOS, bundle ID
   `com.truelytech.habitency` **[verify: pick this or confirm another; it must match what Rork uses]**.
   Download `GoogleService-Info.plist`. For Google sign-in, the **reversed client ID** from that
   plist must be added as a URL scheme in the iOS app. Without this, iOS Google sign-in fails.
2. **Android app registration** — package `com.truelytech.habitency` (already the Capacitor app ID),
   with the signing **SHA-1 fingerprint** registered, and `google-services.json` downloaded.
   ⚠️ The current repo is *missing* `google-services.json` — this is also why Google sign-in fails
   in the current Android app. Rork's cloud signing key will have its own SHA-1 **[verify: get it
   from Rork's build settings/docs and add it in Firebase]**.
3. **Authentication providers enabled**: Google + Email/Password (email-link sign-in is also used
   on web **[verify it's enabled]**).
4. **Authorized domains** include `habitency.vercel.app` and `www.habitency.online` (web fix,
   in progress separately).
5. How Rork ingests Firebase config files (upload `GoogleService-Info.plist` /
   `google-services.json`, or paste values) **[verify in Rork's Firebase integration docs]** —
   do not paste secret keys into the prompt itself; use Rork's config/secret fields.

Store accounts (only when you're ready to publish, not to build/test):
- **Apple Developer Program: $99/year** — required for TestFlight and App Store.
- **Google Play Console: $25 one-time** — required for Play closed testing / release.

---

## 1. Shared backend spec (paste into BOTH prompts)

```text
BACKEND — REUSE EXISTING FIREBASE PROJECT (critical, do not create a new backend):
Use Firebase Authentication and Cloud Firestore from my existing Firebase project
(I will provide the config files separately). The web version of this app already
runs on this project, and all platforms must sync the same user data.

Auth methods: Sign in with Google, email + password sign-in, email + password
account creation, forgot-password email. Show clear error messages for wrong
password, cancelled Google sign-in, and network failure.

Firestore data model — use these EXACT paths and field names (existing web data
must keep working; do not rename anything). All data is per-user; security rules
already restrict users/{uid}/** to the signed-in owner.

users/{uid}/habits/{habitId}
  name: string
  icon: string (an emoji)
  completedWeeks: map of ISO week key "YYYY-Www" (e.g. "2026-W02") to an array
    of 7 booleans, index 0 = Monday ... 6 = Sunday
  activeDays: array of 7 booleans (Mon..Sun) — days this habit is scheduled
  category: string or null
  weeklyGoal: number or null
  hidden: boolean
  sortOrder: number (display order; query habits ordered by sortOrder ascending)
  updatedAt: number (epoch milliseconds)
  NOTE: compute the week key exactly like the web app: ISO week number, but the
  year part is the calendar year of the date. Replicate this quirk so native and
  web write to the same week keys.

users/{uid}/journal_entries/{YYYY-MM-DD}
  content: string
  updatedAt: number (epoch ms)

users/{uid}/reminders/{reminderId}
  day: string, time: string ("HH:mm"), name: string, emoji: string,
  completed: boolean, updatedAt: number

users/{uid}/schedule_items/{itemId}
  time: string ("HH:mm"), task: string, emoji: string or null,
  completed: boolean, updatedAt: number
  (query ordered by time ascending)

users/{uid}/settings/notificationPreferences
  enabled: boolean, reminderTime: number, habitCompletions: boolean,
  dailyReminder: boolean, scheduleReminders: boolean, customReminders: boolean,
  eyeBlinkReminders: boolean, waterIntakeReminders: boolean

users/{uid}/settings/trialStart
  firstRunAt: number (epoch ms) — write once only if missing, never overwrite;
  read it on sign-in so the trial follows the user across devices.

Sync behaviour: load the signed-in user's data on launch/sign-in, save changes
back to the same documents (upsert by stable ID; deleting a habit/reminder/
schedule item deletes its document). Keep a local cache so the app opens
instantly and works offline, then syncs.
```

---

## 2. Prompt A — iPhone app (paste into Rork, iOS/SwiftUI project)

```text
Build a native iPhone app in SwiftUI called "Habitency" — a daily habit tracker.
It is the native version of my existing web app at habitency.vercel.app and must
match its features and data (backend spec below).

SCREENS & FEATURES:
1. Sign-in screen: "Continue with Google" button, email + password sign-in,
   create-account mode, forgot-password. After sign-in go to Home. Sign-out in
   settings. If already signed in, skip straight to Home.
2. Home (habits): header with app name and a live clock; week navigator showing
   the selected week label (e.g. "Dec 29–Jan 4, 2027") with previous/next week
   arrows and a "This Week" button when viewing another week.
   - Weekly habit grid: one row per habit (emoji icon + name), 7 day columns
     Mon–Sun; tap a day cell to toggle completion for that habit/day/week.
     Inactive days (per the habit's activeDays) are dimmed/disabled. Today is
     highlighted. Completed cells are green with a check.
   - Daily progress summary for today (how many of today's active habits done,
     with a progress bar/ring).
   - Add habit: name + emoji picker; new habit starts active all 7 days.
     Edit/delete/hide a habit (long-press or swipe), reorder habits.
   - Monthly calendar view showing completion across the month.
   - Habit statistics (completion percentages / consistency) and weekly report
     cards. Habit goals (weekly goal per habit, progress toward it).
3. Journal: pick a date, write/edit that day's journal entry, save; entries
   sync per date.
4. Reminders: list of reminders (day, time, name, emoji), add/delete/complete;
   local notifications at the reminder times (request notification permission
   politely, not on first launch).
5. Daily schedule: time-ordered list of schedule items (time, task, emoji),
   add/delete, mark completed.
6. Pomodoro timer: focus/break timer with start/pause/reset and a completion
   alert/notification.
7. Settings: notification preferences (toggles matching the backend fields),
   light/dark theme toggle, sign out.

TRIAL & PREMIUM:
7-day free trial starting from the trialStart date in Firestore. During trial
everything is unlocked and a small banner shows days left. After the trial,
habit tracking stays free forever, but Journal, Weekly Report, Reminders,
Pomodoro, and Goals show a locked state with an "Unlock Premium" paywall
screen. [I will wire store in-app purchase separately — build the paywall UI
and a single isPremium flag I can connect; do not hardcode payment links.]

DESIGN (match my current app, don't redesign):
Clean, friendly, rounded cards (large corner radius ~20pt), light theme by
default with full dark-mode support. Primary purple (#7C4DBE-ish, hsl 260 60% 55%),
secondary violet (hsl 280 50% 65%), accent/completed green (hsl 160 55% 50%),
checkbox blue (hsl 195 70% 55%). Title font: a condensed display font like
Bebas Neue for the app title/headers; body font: Inter or SF Pro. Subtle
gradient (purple → green) on the main title. Emoji as habit icons. Smooth,
small animations on toggling a habit (scale pop) and screen transitions.

<PASTE SHARED BACKEND SPEC HERE>
```

## 3. Prompt B — Android app (paste into Rork, Android/Kotlin project)

Same as Prompt A with these substitutions — or paste this full version:

```text
Build a native Android app in Kotlin (Jetpack Compose) called "Habitency" —
a daily habit tracker. It is the native version of my existing web app at
habitency.vercel.app and must match its features and data (backend spec below).
Package name must be com.truelytech.habitency.

[Same SCREENS & FEATURES, TRIAL & PREMIUM, and DESIGN sections as the iPhone
prompt, adapted to Material 3 components and Android conventions: bottom
navigation or drawer for Home / Journal / Reminders / Schedule / Pomodoro,
notification permission requested in context (Android 13+), back button
behaves natively.]

<PASTE SHARED BACKEND SPEC HERE>
```

> Practical tip: generate the iPhone app first, check it against the checklist in §5,
> fix the prompt once, then reuse the corrected prompt for Android. Doing both blind
> doubles the credit spend on the same mistakes.

---

## 4. Current design reference (from code, for your own checking)

- Fonts: **Bebas Neue** (display/titles), **Inter** (body) — `src/index.css`, `tailwind.config.ts`.
- Light: background ~white (hsl 0 0% 98%), primary purple hsl(260,60%,55%), secondary
  hsl(280,50%,65%), accent green hsl(160,55%,50%), completed hsl(160,45%,55%),
  checkbox hsl(195,70%,55%), progress hsl(145,50%,45%), radius 1.25rem.
- Dark: background hsl(0,0%,8%), primary hsl(260,70%,60%), same green/blue family.
- Title uses a primary→accent→secondary gradient text. Cards are large-radius, soft.
- You said: change the total look, but not very much, fix first — so prompts above keep
  this look. Do the redesign later as a follow-up Rork prompt once sync/auth are proven.

## 5. Step-by-step in Rork

1. **Firebase prerequisites first** (§0) — especially iOS app registration +
   `GoogleService-Info.plist`, Android SHA-1 + `google-services.json`. Skipping this =
   Google sign-in broken in native too, same as today.
2. Create a Rork account (your hand — I don't sign up or pay for you). Start on the
   **free plan**: create an iOS project, paste Prompt A (with backend spec), and use
   design/preview mode to check screens, layout, and flow. Iterate on the prompt here —
   free checks first, credits later.
3. When the design looks right, **upgrade to the paid plan** (India Start ₹649/month,
   40 credits per Rork docs — confirm current pricing/credit cost per build in Rork
   before paying **[verify]**) and run the build. Connect Firebase config the way Rork
   asks (upload plist/json or enter values in its settings) **[verify exact flow]**.
4. **Test with the same Google account** you use on habitency.vercel.app. Acceptance
   test: habits you see on web appear in the app; tick a day in the app → reload web →
   tick is there; journal entry syncs both ways; trial days-left matches web.
5. iPhone distribution: Apple Developer $99/yr → Rork submits to **TestFlight** →
   install via TestFlight on your iPhone → then App Store review when ready.
6. Android distribution: Play Console $25 one-time → upload AAB to **closed testing**
   track first (new personal accounts may need a closed-test period with testers
   before production **[verify current Play policy for your account]**) → then production.
7. Repeat with Prompt B for Android once iOS is proven (or vice versa — Android first
   is also fine since your current users/install base is Android).

⚠️ **Payments warning:** the web paywall uses Razorpay/payment links (₹100 / $2 in
`PaywallDialog.tsx`). Apple and Google **require their own in-app purchase** for digital
premium unlocks inside native apps — external payment links in the native app will get
rejected. Plan on StoreKit / Play Billing (or RevenueCat) for the native paywall; the
prompts above deliberately leave an `isPremium` flag to wire. Also note: today "paid"
status is only a local flag on web (`habitex_isPaid`), not stored in Firestore — decide
where premium entitlement lives (Firestore user doc vs store receipt) before launch
**[verify/decide]**. The owner's email is whitelisted as premium in current code —
keep or remove that deliberately, don't let it silently carry over **[verify]**.

## 6. Honest trade-off: Rork native vs your existing Capacitor app

- **Capacitor (current):** one React codebase for web + Android (+ iOS possible with
  `npx cap add ios`, but building iOS still needs a Mac/Xcode or a cloud Mac CI).
  Cheapest to maintain; every fix ships everywhere. Downsides: WebView feel, native
  Google auth plugin fragility (you've felt this), iOS build still blocked without Mac.
- **Rork native:** real SwiftUI + Kotlin, cloud builds solve the no-Mac problem, better
  store presence and native notifications/widgets potential. Downsides: **two extra
  codebases** to maintain forever (every feature × 3 platforms incl. web), Rork
  subscription + credit costs, generated code quality/ownership **[verify export terms]**,
  and Firebase wiring still depends on the §0 prerequisites.
- **Recommendation:** fix and ship the current Capacitor/web app first (in progress —
  auth + update fixes). Use Rork free design mode to prototype the iOS app and validate
  the prompt. Only pay for Rork builds when you're actually ready to publish on the
  App Store — that's the one thing Capacitor can't give you without a Mac. Don't
  maintain three codebases until iOS users are real.

## 7. Unverified / needs your check

- Rork's exact Firebase-config flow, per-build credit cost, and code-export terms **[verify in Rork]**.
- iOS bundle ID choice (`com.truelytech.habitency` suggested) **[verify]**.
- Whether email-link sign-in provider is enabled in Firebase **[verify]**.
- Exact premium-locked feature set taken from `src/pages/Index.tsx` (Journal, Weekly
  Report, Reminders, Pomodoro, Goals show locks; statistics/calendar appear unlocked)
  **[verify this matches your intent]**.
- Premium entitlement source of truth for native (store IAP vs Firestore flag) — decision needed.
- Play closed-testing requirements for your developer account type **[verify]**.
