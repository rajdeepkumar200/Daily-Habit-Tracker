# ✅ Daily Habits Tracker (Habitency) 📅🔥

> A beautiful little habit tracker to help you build consistency, streak by streak — track your daily habits, watch your weekly progress, and actually stick to the goals you set. Simple, elegant, effective. 💪✨

![React](https://img.shields.io/badge/React-18.3-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-38B2AC?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Firestore-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)
![Capacitor](https://img.shields.io/badge/Capacitor-Android-119EFF?style=for-the-badge&logo=capacitor&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Ready-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white)

---

## 📑 Table of Contents

- [📖 About](#-about)
- [✨ Features](#-features)
- [🛠️ Tech Stack](#️-tech-stack)
- [📂 Project Structure](#-project-structure)
- [⚙️ Prerequisites](#️-prerequisites)
- [🚀 Getting Started](#-getting-started)
- [💻 Usage](#-usage)
- [🤝 Contributing](#-contributing)
- [📄 License](#-license)
- [👨‍💻 Author](#-author)

---

## 📖 About

Small habits, done daily, beat big motivation speeches every single time. 😄 This app — **Habitency** on Android (`com.truelytech.habitency`) — is my take on a habit tracker that stays out of your way: add your habits, tick them off each day ✅, and let the weekly charts 📊 show you the truth about your consistency.

Your data lives in **Firebase / Firestore** 🔥 with proper sign-in (Google + email/password), so your habits follow you across devices. It runs as a fast web app, an installable **PWA** 📱, and a native **Android app** via Capacitor — same codebase, everywhere. Oh, and yes… dark mode 🌙. Obviously.

---

## ✨ Features

- ✅ **Daily habit tracking** — tick off habits day by day and build your streak 🔥
- 📊 **Weekly progress visualisation** — see your week at a glance, no spreadsheets needed
- 📈 **Habit statistics** — numbers that show whether you're improving or just telling yourself you are 😅
- 🎯 **Goal setting** — set targets for your habits and chase them properly
- 🔔 **Reminders & notifications** — gentle nudges (Capacitor local notifications on Android) so a busy day doesn't kill a streak
- 🌗 **Dark / Light mode** — easy on the eyes, day or night
- 📱 **PWA support** — install it straight from the browser, no app store needed
- 🤖 **Android app** — the web app is wrapped with Capacitor, with Google sign-in on mobile too
- 🔐 **Firebase Auth** — Google + email/password sign-in, with Firestore security rules in `firestore.rules`
- 📝 **Journal** — a dedicated journal page for daily notes alongside your habits
- 💳 **Payments built in** — Razorpay-powered paywall flow (with optional INR / USD external payment links) for premium access

---

## 🛠️ Tech Stack

| Layer 🎨 | What's in there 🧰 |
|---|---|
| ⚛️ Frontend | React 18 + TypeScript, bundled with Vite 5 |
| 🎨 Styling / UI | Tailwind CSS 3, shadcn-ui (Radix UI components), Lucide icons, `next-themes` for dark mode |
| 🔥 Backend-as-a-service | Firebase — Authentication + Firestore database |
| 🔄 Data & forms | TanStack Query, React Hook Form + Zod validation, date-fns |
| 📊 Charts | Recharts |
| 📱 Mobile | Capacitor 6 (Android) + local notifications + Google Auth plugin |
| 📦 PWA | `vite-plugin-pwa` |
| 💳 Payments | Razorpay |
| 🧹 Tooling | ESLint, PostCSS, Vercel config (`vercel.json`) for web deploys |

---

## 📂 Project Structure

```text
Daily-Habit-Tracker/
├── 📄 index.html               # App entry HTML
├── 📄 package.json             # Scripts & dependencies
├── 📄 .env.example             # Firebase + Razorpay env template 📝
├── 📄 BUILD_INSTRUCTIONS.md    # How to build the Android APK 📱 (read this!)
├── 📄 firestore.rules          # Firestore security rules 🔐
├── 📄 capacitor.config.ts      # Capacitor config (app name: Habitency)
├── 📄 vercel.json              # Vercel deployment config
├── 📄 tailwind.config.ts       # Tailwind theme config 🎨
├── 📁 src/                     # React + TypeScript source
│   ├── 📄 App.tsx
│   ├── 📁 pages/               # Auth, Index, Install, Journal, NotFound
│   ├── 📁 components/          # UI components (incl. paywall dialog)
│   ├── 📁 contexts/  📁 hooks/  📁 lib/  📁 integrations/  📁 plugins/
├── 📁 android/                 # Capacitor Android project 🤖
├── 📁 api/                     # API functions
├── 📁 public/                  # Static assets
└── 📁 scripts/                 # Helper scripts
```

---

## ⚙️ Prerequisites

- 🟢 **npm** and a JavaScript runtime installed on your machine
- 🔥 A **Firebase project** (from the [Firebase Console](https://console.firebase.google.com/)) — you'll need Auth + Firestore enabled
- 💳 A **Razorpay account** (only if you want payments to work — the app runs without it, the paywall just won't charge anyone)
- 🤖 *(Android builds only)* **Android Studio**, if you want the APK — full walkthrough is in [`BUILD_INSTRUCTIONS.md`](./BUILD_INSTRUCTIONS.md) 📖

---

## 🚀 Getting Started

### 1️⃣ Clone it & install 📥

```sh
git clone https://github.com/rajdeepkumar200/Daily-Habit-Tracker.git
cd Daily-Habit-Tracker
npm install
```

### 2️⃣ Set up Firebase 🔥

1. Create a Firebase project
2. Enable **Authentication** providers → **Google** + **Email/Password** 🔐
3. Create a **Firestore** database
4. Apply the rules from `firestore.rules` in Firebase Console → Firestore → Rules

### 3️⃣ Configure your `.env` 🔑

Copy `.env.example` to `.env` and fill in your values (Firebase values come from Firebase Console → Project settings ⚙️):

```bash
# 🔥 Firebase (required)
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=

# 💳 Razorpay (required for payments to work)
VITE_RAZORPAY_KEY_ID=rzp_test_your_actual_key_here

# 🔗 Optional: external payment links used by PaywallDialog
VITE_PAYMENT_URL_INR=https://your-payment-processor.com/pay/inr
VITE_PAYMENT_URL_USD=https://your-payment-processor.com/pay/usd
```

> 💡 Getting your Razorpay key: Razorpay Dashboard → Settings → API Keys → copy your Test Key ID (it starts with `rzp_test_`) and paste it in above.

### 4️⃣ Run it! 🏃‍♂️💨

```sh
npm run dev
```

Then open the local URL Vite prints in your terminal and start tracking. 🎉

### 5️⃣ Handy scripts 🧾

| Command ⌨️ | What it does 🤔 |
|---|---|
| `npm run dev` | Start the dev server with hot reload 🔥 |
| `npm run build` | Production build into `dist/` 📦 |
| `npm run build:dev` | Build in development mode 🛠️ |
| `npm run preview` | Preview the production build locally 👀 |
| `npm run lint` | Run ESLint over the codebase 🧹 |
| `npm run android:sync` | Build + sync the web app into the Android project 🤖 |

### 6️⃣ Building the Android app 🤖📱

Want the APK? The repo has a full step-by-step guide — [`BUILD_INSTRUCTIONS.md`](./BUILD_INSTRUCTIONS.md) — but the short version:

1. Run `npm run android:sync` to build and sync 📦
2. Open **Android Studio** and open the **`android/` folder specifically** (not the project root! ⚠️)
3. Wait for Gradle sync to finish ☕ (seriously, wait for it)
4. **Build → Generate App Bundles or APKs → Generate APKs** ✅
5. Find `app-debug.apk` under `android/app/build/outputs/apk/debug/` 🎉

> 🖥️ On desktop, the easiest "install" is the PWA — Chrome/Edge will offer an **Install App** button on the site, and it works on Windows, macOS and Linux.

---

## 💻 Usage

1. 🔐 **Sign in** with Google or email/password on the Auth page
2. ➕ **Add your habits** — reading 📚, gym 🏋️, coding 💻, whatever you're building
3. ✅ **Check in daily** and keep the streak alive 🔥
4. 📊 **Glance at your weekly progress & stats** to see how you're really doing
5. 📝 **Drop notes in the Journal** when the day deserves a few words
6. 🌙 Flip between dark and light mode whenever your eyes ask nicely

---

## 🤝 Contributing

Contributions, ideas and bug reports are all welcome! 🙌

1. 🍴 Fork the repo
2. 🌿 Create a branch for your change (`git checkout -b feature/my-improvement`)
3. 🧹 Run `npm run lint` before committing, please
4. 📬 Open a Pull Request and tell me what you changed and why

Spotted a bug? 🐛 Open an issue — a screenshot and a couple of steps to reproduce make you my favourite person. ⭐

---

## 📄 License

📝 No `LICENSE` file is included in this repository yet, so all rights are reserved by the author by default. If you'd like to reuse this code somewhere, just ask first! 🙏

---

## 👨‍💻 Author

**Rajdeep Kumar Singh** 🚀

- 🐙 GitHub — [@rajdeepkumar200](https://github.com/rajdeepkumar200)
- 💼 LinkedIn — [Rajdeep Kumar Singh](https://www.linkedin.com/in/rajdeep-kumar-singh-ai)

⭐ If this project helped or inspired you, dropping a star means a lot. Happy habit building! 🌱🔥
