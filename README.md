<p align="center">
  <img src="frontend/logo.png" alt="CareerOS logo" width="112" />
</p>

<h1 align="center">CareerOS</h1>

<p align="center">
  <strong>Experience Your Career Before You Choose It.</strong>
</p>

<p align="center">
  An AI-powered career exploration and skill-development platform built with React, Express, TypeScript, MongoDB, and Sarvam AI.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-0B2545?style=flat-square" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-2E6F9E?style=flat-square" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Express-5-0B2545?style=flat-square" alt="Express 5" />
  <img src="https://img.shields.io/badge/MongoDB-Atlas%20%2F%20Mongoose%209-2E6F9E?style=flat-square" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Sarvam%20AI-Planned%20%26%20Test%20Script-8BBAD9?style=flat-square" alt="Sarvam AI" />
</p>

---

## 1. Project Overview

**CareerOS** is a full-stack career exploration and skill-development platform designed for students, early-career professionals, and career changers. Instead of asking learners to pick a career from bullet-point job descriptions alone, CareerOS brings role exploration, realistic workplace simulations, communication practice, codebase understanding, and profile guidance into one calm, unified workspace.

CareerOS is being built for the **Sarvam AI Year-End Hackathon 2026** (Track: *Learn a New Skill*).

---

## 2. Problem Statement

Students and early-career builders often learn languages, frameworks, and theory without knowing what working in a specific role actually involves. Common friction points include:

- Job descriptions rarely show what day-to-day professional tasks feel like.
- Academic coursework often leaves a gap between knowing concepts and practising workplace judgment.
- Builders struggle to explain their own projects and architectural decisions aloud during interviews.
- Career exploration tools, practice apps, and documents are scattered across disconnected platforms.

---

## 3. Our Solution

CareerOS addresses these gaps through a guided, practical journey:

1. **Discover** — Explore career fields across multiple industries (technology, AI & data, healthcare, teaching, finance, business, design, cybersecurity, skilled trades, marketing, and hospitality).
2. **Personalise** — Complete an optional, guided profile setup featuring copy-paste AI-assisted JSON import (with strict Zod validation and user-confirmed review).
3. **Experience** — Step into a unified **Career Workspace** covering role exploration, task simulation, speaking practice, structured debate, and GitHub repository walkthroughs.

---

## 4. Key Features

| Feature | Description | Current Status |
|---|---|---|
| **Landing Page** (`/`) | Editorial landing page with interactive Canvas dotted-grid cursor spotlight, staggered entrance animations, workspace preview, 3-step flow, and FAQ accordion. | Implemented |
| **Authentication** (`/auth`) | Split-screen Sign In / Sign Up with Zod validation, bcrypt password hashing, HS256 JWT in `httpOnly` cookies, server-side logout revocation, and CSRF Origin checks. | Implemented |
| **Guided Onboarding** (`/onboarding`) | Centered welcome modal (`Set up my profile` / `Do this later`), two-mode copy-paste AI prompt (`Use my existing information` / `Ask me a few questions`), Zod JSON parser with deduplication, multi-industry setup, and MongoDB persistence. | Implemented |
| **Dashboard** (`/dashboard`) | Sidebar-free horizontal workspace dashboard with visible navy-to-ocean-blue ambient gradients, unified icy-blue glass cards, dynamic greeting, 5 workspace entry points, and `My Progress`. | Implemented |
| **Career Explorer** (`/workspace?tab=explorer`) | Browse and compare technology roles, responsibilities, core skills, and enrol for the current session. | Preview UI |
| **Job Simulator** (`/workspace?tab=simulator`) | Realistic task briefs with acceptance criteria and draft evidence submission UI. | Preview UI (backend evaluation planned) |
| **SpeakFlow** (`/workspace?tab=speakflow`) | Timed speaking studio UI (prompt, tone toggle, countdown timer). Multilingual voice agent planned with Sarvam `saaras:v4` & `bulbul:v4-flash`. | Preview UI / Planned |
| **Debate Arena** (`/workspace?tab=debate`) | Structured topic selector, stance toggle, and opening argument composer. AI personas planned. | Preview UI / Planned |
| **RepoLens** (`/workspace?tab=repolens`) | GitHub repository URL validator. Live file-tree inspection and evidence-backed architecture diagrams planned. | Preview UI / Planned |
| **CareerOS AI Companion** | Dedicated dashboard section for planned direct Sarvam LLM career guidance. Currently links to the optional copy-paste profile assistant. | Planned (`Coming soon`) |
| **Career Vault** | Planned private document storage for resumes, certificates, and project docs with future Sarvam Vision extraction and Mayura translation. | Planned (`Coming soon`) |
| **My Progress** | Compact dashboard progress section showing real persisted skill counts and session enrollments with honest empty states. | Implemented (baseline) |

---

## 5. Screenshots and Visual Previews

The approved brand mark is stored at [`frontend/logo.png`](frontend/logo.png) and displayed at the top of this README.

Additional full-page UI screenshots have not been added to the repository yet. To add them later, place optimised images in `docs/screenshots/` and reference them here.

---

## 6. Sarvam AI Integration

> **Honesty note:** No live Sarvam AI calls are currently wired into Express application routes or frontend features. A standalone backend connection test script exists for verifying API credentials.

### Implemented (Test Script Only)
- [`backend/src/scripts/testSarvam.ts`](backend/src/scripts/testSarvam.ts) — Minimal Node.js script using built-in `fetch` and `dotenv/config` to send a single request to `POST https://api.sarvam.ai/v2/chat/completions` with model `sarvam-105b-conversations` and the `api-subscription-key` header.
- [`frontend/src/services/profileAiProvider.ts`](frontend/src/services/profileAiProvider.ts) — Provider-agnostic TypeScript interface preparing for future server-side Sarvam integration (no API keys or fake calls).

### Planned Integrations
See [`docs/architecture/sarvam-ai-and-speakflow.md`](docs/architecture/sarvam-ai-and-speakflow.md) for the full design specification:

| Sarvam Product | Planned Role in CareerOS | Status |
|---|---|---|
| **Sarvam Token Factory (`POST /v2/chat/completions`)** | Career recommendations, Job Simulator assignment generation & evaluation, Debate Arena personas, RepoLens explanations, and AI Companion (`sarvam-105b`, `sarvam-105b-conversations`, configurable open-weight candidates). | Planned (test script exists) |
| **Saaras v4 (`saaras:v4`)** | Speech-to-text with automatic language detection and code-mixed speech (e.g., Hinglish) for SpeakFlow. | Planned |
| **Bulbul v4 Flash (`bulbul:v4-flash`)** | Text-to-speech across **11 planned Indian language options** (Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu, Indian English). | Planned |
| **Mayura** | Indian-language translation where supported by current APIs. | Planned |
| **Sarvam Document AI / Vision** | Resume and certificate extraction for Career Vault. | Planned |

---

## 7. Technology Stack

Verified directly from [`frontend/package.json`](frontend/package.json) and [`backend/package.json`](backend/package.json):

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite 8, TypeScript 5.8, Tailwind CSS 4 (`@tailwindcss/vite`), React Router 8, Zustand 5, React Hook Form 7, Zod 4, `@hookform/resolvers`, Lucide React |
| **Backend** | Node.js (20+ / 24 LTS verified), Express 5, TypeScript 5.8, Mongoose 9, Zod 4, `bcrypt` 6, `jsonwebtoken` 9, `cookie-parser`, `cors`, `helmet`, `express-rate-limit`, `dotenv`, `tsx` |
| **Database** | MongoDB Atlas (single `users` collection with embedded `profile` subdocument) |
| **Testing** | Vitest 5, Supertest 7, React Testing Library 16, `@testing-library/jest-dom`, `jsdom` |
| **Planned Deployment** | Frontend on Vercel, Backend on Render, Database on MongoDB Atlas *(not yet deployed)* |

---

## 8. System Architecture

The frontend and backend run as independent TypeScript applications. In local development, Vite proxies `/api` requests to `http://127.0.0.1:5000` (avoiding Windows IPv6 `localhost` resolution mismatches). All authentication cookies are `httpOnly` and scoped securely; all external secrets stay exclusively on the backend.

```mermaid
flowchart LR
    Browser["Browser (React 19 + Vite SPA)"]
    Proxy["Vite Dev Proxy (/api to 127.0.0.1:5000)"]
    API["Express 5 REST API (backend/)"]
    Auth["Auth & CSRF Middleware (JWT httpOnly Cookie)"]
    DB[("MongoDB Atlas (users + embedded profile)")]
    Sarvam["Sarvam AI API (Planned / test script only)"]

    Browser -->|"credentials: include"| Proxy
    Proxy --> API
    API --> Auth
    Auth --> DB
    API -.->|"backend-only SARVAM_API_KEY"| Sarvam
```

---

## 9. Project Directory Structure

```text
CareerOS/
├── frontend/                     # React 19 + Vite 8 + TypeScript SPA
│   ├── logo.png                  # Approved CareerOS logo asset
│   ├── src/
│   │   ├── components/           # BrandLogo, LiquidGlassBackground, DashboardShell, AppShell, ProtectedRoute
│   │   ├── data/                 # Reference roles catalogue & multi-industry onboarding options
│   │   ├── pages/                # LandingPage, AuthPage, OnboardingPage, DashboardPage, WorkspacePage
│   │   ├── services/             # authApi, profileApi, dashboardApi, profileAiProvider interface
│   │   ├── store/                # Zustand session & workspace state (useCareerStore)
│   │   ├── utils/                # onboardingParser (Zod JSON validation + prompt builders)
│   │   ├── App.tsx               # Routes & session restoration
│   │   ├── App.test.tsx          # Frontend Vitest + RTL tests
│   │   └── index.css             # Tailwind v4 tokens, glass card & motion utilities
│   ├── .env.example
│   ├── package.json
│   └── vite.config.ts
├── backend/                      # Express 5 + Mongoose 9 + TypeScript API
│   ├── src/
│   │   ├── config/               # Zod env validation (env.ts) & MongoDB connector (db.ts)
│   │   ├── middleware/           # requireAuth, csrfOriginCheck, errorHandler
│   │   ├── models/               # Authoritative UserModel (embedded profile subdocument)
│   │   ├── routes/               # health.ts, auth.ts, profile.ts, dashboard.ts
│   │   ├── scripts/              # testSarvam.ts (standalone Sarvam API smoke test)
│   │   ├── utils/                # bcrypt & HS256 JWT / cookie helpers
│   │   ├── validators/           # Zod schemas for auth & profile
│   │   ├── app.ts                # Express app factory
│   │   └── server.ts             # Startup (waits for MongoDB before listening)
│   ├── tests/                    # health.test.ts, auth.test.ts, profile.test.ts, dashboard.test.ts
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── shared/
│   └── contracts/api.ts          # Shared TypeScript route constants & DTO interfaces
├── database/                     # Schema documentation, index specifications & seed rules
├── docs/
│   └── architecture/
│       └── sarvam-ai-and-speakflow.md
├── .gitignore
└── README.md
```

---

## 10. Installation and Local Setup (Windows PowerShell)

### Prerequisites
- Node.js `>= 20` (tested on Node.js `24.19.0` with npm `11.17.0`)
- Git
- A MongoDB Atlas cluster connection string

### 1. Clone the repository
```powershell
git clone https://github.com/justsamridhi/CareerOS.git
Set-Location CareerOS
```

### 2. Install backend dependencies
```powershell
Set-Location backend
npm install
```

### 3. Install frontend dependencies
```powershell
Set-Location frontend
npm install
```

---

## 11. Environment Variables

Copy the example templates and fill in real values locally. **Never commit `.env` files, API keys, database URIs, or secrets.**

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

### Backend (`backend/.env`)
| Variable | Required | Description |
|---|---|---|
| `NODE_ENV` | Yes | `development`, `test`, or `production` |
| `PORT` | Yes | Express port (default `5000`) |
| `CLIENT_ORIGIN` | Yes | Allowed CORS & CSRF origin (e.g., `http://localhost:5173`, no trailing slash) |
| `MONGODB_URI` | Yes (runtime) | MongoDB Atlas connection string |
| `JWT_SECRET` | Yes (auth) | Random secret for HS256 JWT signing (`>= 16` chars; use `>= 32` in prod) |
| `JWT_EXPIRES_IN` | Yes | Token lifetime (default `1d`) |
| `COOKIE_SECRET` | Optional | Secret for cookie signing (`>= 16` chars if set) |
| `SARVAM_API_KEY` | Optional | Used only by `backend/src/scripts/testSarvam.ts` (never exposed to frontend) |

### Frontend (`frontend/.env`)
| Variable | Required | Description |
|---|---|---|
| `VITE_API_BASE_URL` | Optional | Leave empty in local dev so Vite proxies `/api` to `http://127.0.0.1:5000`. Set to the deployed backend URL in production. |

---

## 12. Running Frontend, Backend & Verification

### Start the backend (Terminal 1)
```powershell
Set-Location backend
npm run dev
```
The server connects to MongoDB Atlas before binding to `http://localhost:5000`.

### Start the frontend (Terminal 2)
```powershell
Set-Location frontend
npm run dev
```
Open `http://localhost:5173`.

### Typecheck, test, and build
```powershell
# Backend
Set-Location backend
npm run typecheck
npm run test
npm run build

# Frontend
Set-Location frontend
npm run typecheck
npm run test
npm run build
```

### Standalone Sarvam API test script (optional)
After adding `SARVAM_API_KEY` to `backend/.env`:
```powershell
Set-Location backend
npx tsx src/scripts/testSarvam.ts
```

---

## 13. API Overview

All implemented endpoints are prefixed with `/api/v1`:

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v1/health` | Public | Returns service health and MongoDB connection state |
| `POST` | `/api/v1/auth/signup` | Public (rate-limited) | Creates user, hashes password with `bcrypt`, sets `httpOnly` cookie |
| `POST` | `/api/v1/auth/login` | Public (rate-limited) | Verifies credentials (generic `401` on failure), sets `httpOnly` cookie |
| `POST` | `/api/v1/auth/logout` | Optional cookie | Increments server-side `tokenVersion` to revoke old JWTs, clears cookie |
| `GET` | `/api/v1/auth/me` | Required | Returns authenticated safe user payload |
| `GET` | `/api/v1/profile` | Required | Returns authenticated user's embedded profile & `profileCompleted` |
| `PUT` | `/api/v1/profile` | Required | Partially updates profile fields via `$set` without overwriting account fields |
| `GET` | `/api/v1/dashboard/summary` | Required | Returns user summary, honest metric counts, and up to 3 deterministic recommendations |

---

## 14. Database Architecture

CareerOS currently uses **one authoritative Mongoose collection** in [`backend/src/models/User.ts`](backend/src/models/User.ts):

- **`users`**
  - Account fields: `fullName`, `email` (unique, lowercase, trimmed), `passwordHash` (`select: false`), `role` (`student` \| `admin`), `profileCompleted`, `tokenVersion`, timestamps.
  - Embedded `profile` subdocument: `careerInterests`, `customInterest`, `rolesAndCourses`, `primaryGoal`, `experienceLevel` (`""` \| `beginner` \| `exploring` \| `some_experience` \| `experienced`), `workingStyle`, `skills`, `education`, `projects`, `workExperience`, `careerGoals`, `selectedStartingRole`, `onboardingStatus` (`not_started` \| `in_progress` \| `skipped` \| `completed`).

See [`database/README.md`](database/README.md) and [`database/indexes/README.md`](database/indexes/README.md) for planned future collections (`careerpaths`, `enrollments`, `assignments`, `submissions`, `evaluations`, `speakingsessions`, `repositories`, `repositoryanalyses`, `applications`, `notifications`, `progress`).

---

## 15. Security Considerations

- Passwords hashed with **`bcrypt`** (12 rounds); `passwordHash` is excluded by default (`select: false`) and stripped by `toSafeUser()`.
- Session JWTs pinned to **`HS256`** and stored exclusively in **`httpOnly` cookies** (`secure: true; sameSite: "none"` in production; `sameSite: "lax"` in development). Nothing is stored in `localStorage`.
- Server-side logout revocation via `tokenVersion` increment on MongoDB.
- Generic `"Invalid email or password."` error on login failures to prevent account enumeration.
- **CSRF defense:** `csrfOriginCheck` validates the `Origin` header against `CLIENT_ORIGIN` on state-changing requests alongside CORS `credentials: true`.
- Security headers via **Helmet** and global + stricter auth rate limiting via **`express-rate-limit`**.
- Strict ownership enforcement: every profile and dashboard query resolves strictly from `req.user.id` (never trusting frontend-supplied user IDs).
- Environment secrets validated with Zod on boot; startup logs never print `MONGODB_URI`, passwords, or API keys.

---

## 16. Current Implementation Status

| Status | Modules |
|---|---|
| **Implemented** | Landing page with interactive Canvas dotted spotlight · Full-stack JWT cookie authentication (`/auth` + backend endpoints) · Guided multi-industry onboarding with two-mode AI prompt builder & Zod JSON import (`/onboarding` + `GET/PUT /api/v1/profile`) · Simplified sidebar-free Dashboard with icy-blue glass cards (`/dashboard` + `GET /api/v1/dashboard/summary`) · Standalone Sarvam API test script (`testSarvam.ts`) |
| **In Progress** | Career Workspace UI modules (`/workspace`: Career Explorer, Job Simulator, SpeakFlow, Debate Arena, RepoLens) — interactive preview UI built; backend persistence & AI execution pending |
| **Planned** | Direct Sarvam Token Factory integration (Job Simulator evaluation, Debate Arena personas, RepoLens analysis, AI Companion chat) · SpeakFlow multilingual voice agent (`saaras:v4` + `bulbul:v4-flash` across 11 Indian languages) · Career Vault private document storage with Sarvam Vision & Mayura · Persistent Enrollments, Progress history & Application Tracker · Production deployment (Vercel & Render) |

---

## 17. Roadmap

1. **Workspace Persistence:** Add MongoDB models and REST endpoints for Career Paths, Enrollments, Job Simulator submissions, and Application Tracker.
2. **Sarvam AI Backend Integration:** Build the modular `backend/src/integrations/sarvam/` service over `/v2/chat/completions` for recommendations, evaluations, Debate Arena, and AI Companion.
3. **SpeakFlow Multilingual Voice:** Connect `saaras:v4` (STT) and `bulbul:v4-flash` (TTS) with fair, non-penalising feedback across the 11 planned Indian languages.
4. **RepoLens:** Connect GitHub REST API file-manifest inspection with evidence-verified architecture explanations.
5. **Career Vault:** Add private authenticated document storage with Sarvam Vision extraction and Mayura translation.
6. **Production Deployment:** Deploy `frontend/` to Vercel and `backend/` to Render with cross-origin cookie verification.

---

## 18. Contributing

1. Fork or branch from `main`.
2. Keep changes focused and preserve existing TypeScript strictness (no `any`, `@ts-ignore`, or unverified mocks).
3. Never commit `.env` files, API keys, or credentials.
4. Run `npm run typecheck`, `npm run test`, and `npm run build` in the affected folder(s) before opening a pull request.

---

## 19. Team & Acknowledgements

- Built for the **Sarvam AI Year-End Hackathon 2026** (*Learn a New Skill* track).
- Repository: [github.com/justsamridhi/CareerOS](https://github.com/justsamridhi/CareerOS)
- Official Sarvam AI documentation: [docs.sarvam.ai](https://docs.sarvam.ai/)
- **Deployment status:** Not yet deployed (Vercel & Render planned).
- **Local verification:** Run `npm run typecheck`, `npm run test`, and `npm run build` in both `backend/` and `frontend/`.

---

## 20. License

No `LICENSE` file has been added to this repository yet. Confirm the preferred open-source license (e.g., MIT) before public distribution.
