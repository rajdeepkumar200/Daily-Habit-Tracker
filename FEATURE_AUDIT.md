# Habitency — Feature & Logic Audit (30 Dec 2026)

Audited from `src/` at local HEAD `3bffb95` + the already-pushed fix commit
`f9883c9` changes present in the working tree. Purpose: redesign the UI
without changing any logic or data model. **Nothing in this audit changes
behaviour; it documents what exists.**

Stack: React 18 + TypeScript + Vite + Tailwind + shadcn/Radix, Firebase
Auth + Firestore, HashRouter, PWA (vite-plugin-pwa), Capacitor 6 Android.

## Screens / routes (HashRouter, `src/App.tsx`)
| Route | Screen | Notes |
|---|---|---|
| `/` | Dashboard (`pages/Index.tsx`, 1089 lines) | Everything lives here; redirects to `/auth` when signed out |
| `/auth` | Auth (`pages/Auth.tsx`) | Google, email/password, email-link, forgot/new password, Android APK download button |
| `/journal` | Daily Journal | Premium-gated (`RequirePremium`) |
| `/paywall` | Paywall page | Razorpay / external payment links |
| `/install` | PWA install instructions | Per-browser detection, iOS Safari guidance |
| `*` | NotFound | |

Global overlays in `App.tsx`: TrialBanner, WelcomeDialog/TrialEndedDialog,
StartupPermissionPrompt, BrandFooter, toasters, DevTrialReset (dev only),
FirebaseConfigError screen when `VITE_FIREBASE_*` env is missing.

## Feature inventory (dashboard)
1. **Habits** — 12 seeded defaults; add (name + emoji picker incl. custom
   emoji), rename, change icon, delete (single + bulk multi-select),
   hide/show, mark "completed" (discontinue → hidden + `completedDate`,
   restorable), drag-to-reorder (`@hello-pangea/dnd`), per-habit active
   days (Mon–Sun toggles), weekly goal, category field (stored, barely
   surfaced), quick one-off "temporary task for today".
2. **Weekly grid** — `MonthlyHabitCalendar` is really a month view with a
   Mon–Sun week grid per habit, month navigation, consistency graph,
   progress column, streak flame. Week selector on dashboard (prev/next
   week, "This Week"); past weeks read-only on mobile.
3. **Statistics** — `HabitStatistics` (completion %, best streak, this
   week) — currently only in a commented-out mobile block, i.e. not
   reachable in the live UI.
4. **Weekly report** — `WeeklyReportCards`: per-day task/habit progress
   rings for the week. Premium-locked after trial.
5. **Goals** — `HabitGoals`: set weekly goal per habit. Premium-locked.
6. **Journal** — date picker + textarea, one entry per date, local +
   Firestore sync. Premium-locked route.
7. **Reminders** — `RemindersRedesigned`: custom reminders (day, time,
   name, emoji, complete toggle), eye-break (20-min), water (interval
   15–60 min), body-active fullscreen views, sound on/off, alarm tone.
   Premium-locked.
8. **Daily schedule** — `DailySchedule` component + schedule state/sync/
   notifications exist, but the component is **not rendered anywhere**
   (dead UI, live data). Redesign surfaces it again.
9. **Pomodoro** — `PomodoroTimerWithPopup`: presets 5–60 min, focus/break,
   expand popup, Android foreground plugin; focus mode force-enables
   eye/water reminders. Premium-locked.
10. **Notifications** — web Notification API + Capacitor local
    notifications; prefs: enabled, reminder time, habit completions,
    daily/schedule/custom reminders, eye/water, sound, alarm tone.
    `NotificationPrompt`, `StartupPermissionPrompt`, `ReminderAlert`
    fullscreen alerts with sound.
11. **Settings** — theme (light/dark/system via `next-themes`-style local
    handling), notification settings, show hidden habits, contact form,
    install app, sign out, background-running guidance.
12. **Onboarding/motivation** — `WelcomeDialog`, `MotivationModal` (daily),
    `OnboardingTour` (driver.js), `MobileInstallPrompt`.
13. **Clock widget** — decorative clock on dashboard.
14. **Trial/paywall** — see logic below; `PaywallDialog` + `PaywallPage`,
    Razorpay key + INR/USD external payment links from env.

## Core logic rules (do not change in redesign)
- **Week key**: `completedWeeks: { 'YYYY-Www': boolean[7] }`, index
  0=Mon…6=Sun. Week number is ISO-style (Thursday rule) but the year is
  the **calendar year of the date**, not the ISO week-year — the known
  `YYYY-Www` quirk around New Year. Week navigation assumes 52 weeks/year
  (wraps W52→W01, never W53). Both quirks preserved as-is.
- **Toggle**: only on active days; toggling today fires a completion
  notification if permission granted.
- **Streak** (`MonthlyHabitCalendar.calculateStreak`): counts backwards
  within the *displayed week's* array only, skipping inactive days —
  so the flame is a within-week streak, not a true multi-week streak.
  (Redesign's Today cards compute a display-only multi-week streak from
  the same data; stored data unchanged.)
- **Visibility**: hidden habits filtered unless "show hidden" on;
  completed habits disappear after completion day; temporary tasks
  disappear after their creation day.
- **Sync** (`useDataSync`): localStorage first (`habits-v3`, `schedule`,
  `reminders`, `notificationPrefs`, `journal-entries`), debounced 200 ms
  Firestore writes when signed in + data loaded. Cloud fetch merges
  `completedWeeks` by union (never lose a completion). Account switch /
  logout clears local data; first login keeps local data. Migration is a
  deliberate no-op.
- **Firestore paths**: `users/{uid}/habits/{id}` (name, icon,
  completedWeeks, activeDays, category, weeklyGoal, hidden, sortOrder,
  updatedAt — note: `completedDate`/`isTemporary`/`createdDate` are
  local-only, dropped on save), `users/{uid}/schedule_items`,
  `users/{uid}/reminders`, `users/{uid}/journal_entries/{YYYY-MM-DD}`,
  `users/{uid}/settings/notificationPreferences`,
  `users/{uid}/settings/trialStart` (write-once `firstRunAt`).
- **Trial/entitlement** (`useEntitlement`): 7-day trial from
  `habitex_firstRunAt` (cloud is source of truth), paid flag is
  localStorage-only (`habitex_isPaid`), owner email whitelisted.
  Locked after trial: Journal, Weekly Report, Goals, Reminders,
  Pomodoro. Habits themselves stay free. Dev-only force-expire flag.
- **Auth** (`AuthContext`): Google popup on web with redirect fallback,
  native Capacitor Google plugin on Android, email/password, email-link
  sign-in, password reset. Authorized domains verified 29 Dec 2026.
- **PWA/Android update**: SW autoUpdate + reload on new version (web
  only, skipped in Capacitor); Android checks `app-update.json` on
  launch and installs newer APK via native plugin. Version trio
  (build.gradle / appUpdate.ts / app-update.json) must bump together.
- **Reminders engine**: 5-second interval checks; eye-break every
  20 min, water every N min, both forced during Pomodoro focus.

## Current UX problems (vs modern habit apps — patterns only)
Top apps (Habitify, Streaks, Loop, Finch, Atoms) share: today-first
home, one-tap check-off, big touch targets, a progress ring, week strip,
bottom tab bar on mobile, calm palette, streak front-and-centre.
Habitency today:
- Opens on a dense month grid/table — today is not the hero; checking
  today means finding the right cell in a grid.
- No bottom navigation; features are one long scroll (mobile) or a
  duplicated two-column layout (desktop) — same components rendered
  twice with `lg:hidden` / `hidden lg:block`, hard to maintain.
- Loud gradient display font (Bebas Neue) + purple/green gradients,
  small text (10–12px labels), small tap targets in the grid.
- Stats component unreachable; schedule UI dead; journal/settings hidden
  behind two small icon buttons top-right.
- Multiple competing popups on load (motivation, notifications, install,
  onboarding, welcome) before the user sees their habits.
- Dark mode exists but palette is harsh (pure near-black, saturated
  purple); card colour tokens are misused (`--card` is a mid-tone with
  white foreground, so cards can't be used normally).

## Redesign plan (UI only)
Today-first home (greeting, progress ring, week strip, one-tap habit
cards with streak), tab navigation (Today / Week / Insights / More)
with mobile bottom bar + desktop top bar, calm palette + Inter/Sora type,
every existing feature kept reachable under the tabs, auth/journal
restyled to match. Zero changes to logic, routes, Firestore paths,
entitlement, auth, update check, or SW registration.
