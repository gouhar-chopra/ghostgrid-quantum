# GHOSTGRID — The Rogue-AI Decoy Room

> Catch the signal. Enter the grid. Reveal the threat.

GHOSTGRID is a full-stack, controlled cybersecurity deception and threat monitoring simulation platform. It demonstrates how suspicious activity can be detected with deterministic rules, diverted into an isolated virtual decoy terminal, logged in real time to Cloud Firestore, and analyzed with structured intelligence reports powered by the Google Gemini API (server-side only).

**Simulation Notice:** All terminal sessions, files, identities, commands, and events inside GHOSTGRID are completely fictional and isolated in memory and Firestore. No real operating system, shell, external network, or production machine is ever accessed.

---

## Core Principles

1. **DETECT** — Deterministic rule-based evaluation with capped per-rule weights (0–100 threat score).
2. **DIVERT** — Safe allowlisted decoy terminal sandbox (`decoy-server`) with fictional files.
3. **OBSERVE** — Real-time Cloud Firestore event recording, activity logs, charts, and notifications.
4. **ANALYZE** — Server-side Gemini API structured JSON threat reports with human-review disclaimers.

---

## Architecture & Stack

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, Framer Motion, Lucide React, Recharts
- **Authentication & Database:** Firebase Authentication (Google & Email/Password), Cloud Firestore with strict owner-isolated security rules (`firestore.rules`)
- **Backend API (`server.ts`):** Express server running on port 3000 with cryptographic Firebase ID token verification (JWKS), per-user rate limiting, Zod validation, and `@google/genai` Interactions API (`gemini-helium`)
- **Exports:** Formula-sanitized CSV logs, plain-text terminal log dumps, and PDF security reports via `jsPDF` + `jspdf-autotable`

---

## Project Structure

- `server.ts` — Express server, Vite middleware, ID token verifier, rate limiter, `/api/health`, `/api/health/check-gemini`, `/api/gemini/analyze-session`, `/api/gemini/generate-decoy-file`
- `firebase-blueprint.json` — Data schema blueprint
- `firestore.rules` — Hardened owner-scoped Firestore security rules
- `src/services/firebase/` — Firebase app, Auth, Firestore initialization & structured error handler
- `src/services/auth/` — Google sign-in, email/password auth, password reset, profile sync
- `src/services/firestore/` — Bounded live subscriptions and atomic batch writes
- `src/services/detection/` — Deterministic rule engine with capped occurrence weights
- `src/services/simulation/` — Safe allowlisted terminal parser & fictional virtual filesystem
- `src/services/gemini/` — Authenticated client bridge to `/api/gemini/*`
- `src/contexts/` — `AuthContext` & `GhostGridContext`
- `src/components/` — TopNav, SearchModal, NotificationsPanel, DecoyTerminal, Dashboard charts/feeds
- `src/pages/` — Login, Register, Dashboard, DecoySessions, SessionDetails, ActivityLogs, ThreatIntelligence, Reports, SystemHealth, Settings

---

## Environment Variables

See `.env.example`:

- `GEMINI_API_KEY` — **Server-side only.** Configure in **Settings > Secrets** (never prefix with `VITE_`).
- `APP_URL` — Automatically injected at runtime.
- `VITE_FIREBASE_*` — Optional manual config documentation (AI Studio manages `firebase-applet-config.json` automatically).

---

## Firebase Console Setup Note

- **Google Sign-in** is enabled automatically.
- To enable **Email/Password** registration and login, open the Firebase Console → **Authentication** → **Sign-in method** → enable **Email/Password**.

---

## Local Development & Verification

```bash
npm install
npm run dev          # Runs Express + Vite middleware on http://localhost:3000
npm run lint         # TypeScript check
npm run lint:rules   # ESLint check for firestore.rules
npm run build        # Production build to dist/
```

---

## Demo Walkthrough

1. Sign in with Google (or Email/Password once enabled).
2. Click **Launch Interactive Demo** on the Dashboard to initialize a simulated decoy session and record sample suspicious events.
3. Run allowlisted terminal commands (`ls`, `pwd`, `whoami`, `cat company_records.txt`, `status`, `help`) or click **Simulate Event** triggers.
4. Watch KPIs, the Threat Frequency chart, and Recent Activity update in real time.
5. Open **Decoy Sessions** → click a session → inspect the deterministic score breakdown and click **Analyze Session with Gemini**.
6. Review saved reports in **Threat Intel**, filter/export logs in **Activity Logs**, and generate PDF/CSV reports in **Reports**.
