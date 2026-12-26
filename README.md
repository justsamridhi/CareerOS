<p align="center">
  <img src="frontend/logo.png" alt="CareerOS logo" width="112" />
</p>

<h1 align="center">CareerOS</h1>

<p align="center">
  <strong>Try the real job before you commit to the career.</strong>
</p>

<p align="center">
  An AI-powered career exploration, workplace simulation, communication coaching, and codebase-understanding platform built with React, Vite, Express, TypeScript, MongoDB Atlas, and Sarvam AI.
</p>

<p align="center">
  <a href="https://careeros-frontend-ky2a.onrender.com">Live App</a> ·
  <a href="https://github.com/justsamridhi/CareerOS">GitHub Repository</a> ·
  <a href="docs/RENDER_DEPLOYMENT.md">Deployment Guide</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-0B2545?style=flat-square" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite-8-2E6F9E?style=flat-square" alt="Vite" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-0B2545?style=flat-square" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Express-5-2E6F9E?style=flat-square" alt="Express 5" />
  <img src="https://img.shields.io/badge/MongoDB-Atlas%20%2F%20Mongoose%209-0B2545?style=flat-square" alt="MongoDB Atlas and Mongoose 9" />
  <img src="https://img.shields.io/badge/Sarvam%20AI-Integrated-2E6F9E?style=flat-square" alt="Sarvam AI" />
</p>

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Problem Statement & Pain Points](#2-problem-statement--pain-points)
3. [Target Users](#3-target-users)
4. [Features & Modules](#4-features--modules)
5. [System Architecture](#5-system-architecture)
6. [System Workflow](#6-system-workflow)
7. [Technology Stack](#7-technology-stack)
8. [Project Structure](#8-project-structure)
9. [Local Setup & Installation](#9-local-setup--installation)
10. [Environment Variables](#10-environment-variables)
11. [API Overview](#11-api-overview)
12. [Database Design](#12-database-design)
13. [Testing & Quality Assurance](#13-testing--quality-assurance)
14. [Deployment Guide](#14-deployment-guide)
15. [Security & Best Practices](#15-security--best-practices)
16. [Roadmap & Status](#16-roadmap--status)
17. [Contributing](#17-contributing)
18. [License & Acknowledgements](#18-license--acknowledgements)

---

## 1. Project Overview

**CareerOS** is a full-stack career exploration and skill-development platform built to help learners **try real work before committing to a career path**.

Rather than relying on static career quizzes or dense job portals, CareerOS brings together career discovery, role matching, realistic workplace simulation, multilingual speaking practice, and deterministic GitHub repository analysis inside a single calm, responsive workspace.

**What makes CareerOS different:**
- **Evidence-first matching & analysis:** Role Match, RepoLens architecture diagrams, and RepoLens slides are grounded in real database records, AST static analysis, and source references — never fabricated demos or hidden prompts.
- **Voice-native Indian language AI:** Powered by **Sarvam AI** (`sarvam-105b`, `sarvam-105b-conversations`, `embeddinggemma-2`, `sarvam-prism`, `sarvam-translate:v1`, `saaras:v4`, `bulbul:v3`, and `bulbul:v4-flash`).
- **One connected journey:** Choosing a role in Career Explorer persists into Job Simulator, practising communication runs inside SpeakFlow, and preparing to defend a real GitHub project runs inside RepoLens.

---

## 2. Problem Statement & Pain Points

- **Choosing blind:** Students pick degrees or career tracks without experiencing what day-to-day work in that role actually looks like.
- **Limited practical exposure:** Academic theory rarely bridges the gap to realistic workplace judgment, communication, and trade-offs.
- **Unclear skill gaps:** Learners struggle to tell which skills they already have versus which ones to build before applying.
- **Scattered guidance:** Role discovery, speaking practice, resume preparation, and project defense live across disconnected tools.
- **Difficulty presenting technical projects:** Developers often struggle to map, understand, and clearly pitch their own GitHub repositories during interviews.
- **Lack of speaking practice:** Learners rarely get structured, low-pressure feedback on workplace conversations and debates in English or Indian languages.

---

## 3. Target Users

- **School & university students** exploring career options across industries.
- **Fresh graduates** preparing for technical interviews and project defense.
- **Early-career professionals** identifying transferable skills and lateral/upward moves.
- **Career switchers** testing realistic role expectations before transitioning.
- **Self-taught builders** seeking clear architecture views, pitches, and speaking practice around their public GitHub repos.

---

## 4. Features & Modules

| Module | Status | What It Does | How Users Interact |
|--------|--------|--------------|--------------------|
| **Authentication & Onboarding** | **Implemented** | Secure registration, login, logout with token revocation, and profile onboarding (skills, interests, selected role). | Sign up / sign in on `/auth`, complete onboarding, and restore sessions automatically via `httpOnly` cookies. |
| **Career Explorer & Role Match** | **Implemented** | Browse/search/filter curated roles across industries, view skill-gap breakdowns, save careers, and run semantic Role Match (`embeddinggemma-2` + `sarvam-105b` with deterministic fallback). | Open **Workspace → Career Explorer**, search roles, inspect details, select a starting role, and open Job Simulator. |
| **Job Simulator** | **Implemented** | Loads the user's saved `selectedStartingRole` from MongoDB and presents realistic role-specific tasks (never falling back to another role's tasks). | Pick a role in Career Explorer and launch **Job Simulator**. |
| **Live Opportunities & Easy Apply Prep** | **Implemented** | Opportunity discovery and structured application-preparation flows integrated with existing job postings and profile data. | Explore opportunities from Career Explorer and prepare copy-ready application details. |
| **SpeakFlow — Rehearse** | **Implemented** | AI workplace communication rehearsal using `sarvam-105b`, `sarvam-105b-conversations`, `saaras:v4`, and `bulbul:v4-flash` with editable briefs, goals, and comparisons. | Enter what you're preparing for, practise by voice or text, review quoted feedback, and retry. |
| **SpeakFlow — AI Debate & Live Rooms** | **Implemented** *(LiveKit optional)* | 1v1 3-turn AI Debate with Stop voice and Help hints; Live Rooms backed by LiveKit when configured. | Open **SpeakFlow → Debate**, practise 1v1 turns or join/host Live Rooms (requires LiveKit env vars). |
| **SpeakFlow — Language Foundation** | **Implemented** | Centralized language registry and saved practice language preferences (`en-IN`, `hi-IN`) with translation/transliteration helpers. | Select preferred practice language from the top SpeakFlow bar. |
| **SpeakFlow — Vocabulary & Community** | **Implemented** *(Community hidden in main nav)* | Spaced-repetition vocabulary decks (FSRS-4.5) and language-exchange backend routes preserved in the codebase. | Existing API routes remain intact under `/api/v1/speakflow/*`. |
| **RepoLens** | **Implemented** | Analyses public GitHub repositories without executing repo code: AST imports, Express router mounts, feature grouping, chunk/token budgets, versioned caching (`ANALYZER_VERSION`), **Overview** (4-section clean view + Details drawer + `Explore` + `Health` + Pitch practice), **Architecture** (`Layered` / `Directories` / `Files` modes + mode-matched Mermaid + SVG/PNG export), **Code Digest** (Gitingest-style filters + secret masking), **Slides** (5-slide branded CareerOS™ deck + PDF/PNG/JSON export), and **Voice Interview** (`saaras:v4` + `bulbul:v3` `"priya"` + `sarvam-105b` + `sarvam-prism`). | Paste a public GitHub URL in **Workspace → RepoLens**, optionally estimate AI calls, analyse/re-analyse, explore tabs, and practise defending your project. |
| **AI Companion & Career Vault** | **Planned / UI Preview** | Dashboard preview cards marked *Coming soon*. | Visible on dashboard as planned future modules. |
| **n8n Automation Webhooks** | **Optional / Not Deployed** | Documented workflow templates for SpeakFlow community automation. | Enable via `N8N_WEBHOOK_BASE_URL` and `N8N_WEBHOOK_SECRET` when deployed. |

---

## 5. System Architecture

```mermaid
flowchart TB
  User["User (Browser)"] --> FE["Frontend: React 19 + Vite + Tailwind CSS v4 (Render Static Site)"]
  FE -->|"Same-origin /api/* rewrite (httpOnly cookie)"| BE["Backend: Express 5 + TypeScript (Render Web Service)"]

  subgraph API["Backend Core"]
    MW["Helmet + CORS + CSRF Origin Check + Rate Limiting + Zod"]
    Auth["JWT Auth (bcrypt + tokenVersion)"]
    Routes["REST Routes: auth, profile, careers, jobs, applications, repolens, speakflow"]
    Jobs["In-process Async Jobs (RepoLens map-reduce + jobScheduler)"]
  end

  BE --> MW --> Auth --> Routes
  Routes --> Jobs

  Routes --> DB[("MongoDB Atlas (Mongoose 9)")]
  Jobs --> DB

  Routes --> Sarvam["Sarvam AI APIs (105B, Conversations, EmbeddingGemma-2, Prism, Translate, Saaras v4, Bulbul v3/v4-flash)"]
  Jobs --> GitHub["GitHub REST API (public repo tree & files)"]
  Routes -.->|"Optional"| LiveKit["LiveKit Cloud (WebRTC Live Rooms)"]
  Routes -.->|"Optional"| N8N["n8n Webhooks"]
```

---

## 6. System Workflow

```mermaid
flowchart LR
  A["Landing Page"] --> B["Sign Up / Sign In (/auth)"]
  B --> C["Onboarding (Profile & Skills)"]
  C --> D["Dashboard"]
  D --> E["Career Explorer & Role Match"]
  D --> F["Job Simulator"]
  D --> G["SpeakFlow (Rehearse / Debate / History)"]
  D --> H["RepoLens (Overview / Explore / Health / Architecture / Digest / Slides / Interview)"]
  E -->|"Saves selectedStartingRole"| F
  E & F & G & H --> I["Saved Results & History in MongoDB Atlas"]
```

---

## 7. Technology Stack

| Category | Technology | Purpose in CareerOS |
|----------|------------|---------------------|
| **Frontend** | React 19, Vite 8, TypeScript 5.8 | Single-page application, routing, fast builds, strict type safety. |
| **Styling & UI** | Tailwind CSS v4, Lucide React | Beach-blue, seafoam, and warm ivory design system and icons. |
| **Forms & State** | React Hook Form, Zod, Zustand | Form validation and lightweight client state management. |
| **Architecture Diagrams** | `@xyflow/react`, `elkjs` | Interactive layered & directory architecture diagrams in RepoLens. |
| **Realtime Audio (optional)** | `livekit-client`, `@livekit/components-react` | WebRTC live audio rooms for SpeakFlow Live Rooms. |
| **Backend** | Node.js (>=20), Express 5, TypeScript 5.8 | Modular REST API and static-analysis engine. |
| **Database & ODM** | MongoDB Atlas, Mongoose 9 | Persistence for users, profiles, careers, jobs, SpeakFlow, and RepoLens. |
| **Auth & Security** | `bcrypt`, `jsonwebtoken`, `cookie-parser`, `helmet`, `cors`, `express-rate-limit` | Password hashing (12 rounds), HS256 `httpOnly` JWT cookies, CSRF origin check, security headers, rate limiting. |
| **AI Services** | Sarvam AI (`sarvam-105b`, `sarvam-105b-conversations`, `embeddinggemma-2`, `sarvam-prism`, `sarvam-translate:v1`, `saaras:v4`, `bulbul:v3`, `bulbul:v4-flash`) | Role Match embeddings, explanations, multilingual rehearsal/debate, RepoLens summaries, architecture verb verification, STT, TTS, translation. |
| **Static Analysis** | TypeScript Compiler API (`typescript`) | Deterministic AST parsing of imports, routes, mounts, and call chains in RepoLens (never executes analysed repo code). |
| **Testing** | Vitest, Supertest, Testing Library, jsdom | Backend unit/API tests and frontend component/lazy-loading tests. |
| **Deployment** | Render Blueprint (`render.yaml`) | Free-tier backend Web Service + frontend Static Site with same-origin `/api/*` rewrite. |

---

## 8. Project Structure

```text
CareerOS/
├── render.yaml                  # Render Blueprint (backend Web Service + frontend Static Site)
├── verify.ps1                   # Local verification script (runs typecheck, test, build -> verify.log)
├── README.md                    # Project documentation
├── docs/
│   ├── RENDER_DEPLOYMENT.md     # Render Blueprint deployment & troubleshooting guide
│   ├── DEPLOYMENT.md            # General production checklist
│   ├── repolens-requirements.md # RepoLens feature audit checklist
│   ├── repolens-test-cases.md   # RepoLens edge cases documented
│   └── repolens-report.md       # RepoLens implementation status report
├── backend/
│   ├── package.json             # Express 5 + TypeScript scripts & dependencies
│   ├── tsconfig.json            # Strict TypeScript build config (src -> dist)
│   ├── .env.example             # Backend environment variable placeholders
│   ├── src/
│   │   ├── server.ts            # Bootstraps DB, Express server, scheduler & graceful shutdown
│   │   ├── app.ts               # Helmet, CORS, rate limit, scoped JSON parsers & route mounts
│   │   ├── config/              # env.ts (Zod validation) & db.ts (Mongoose connection)
│   │   ├── middleware/          # auth.ts (requireAuth, csrfOriginCheck) & errorHandler.ts
│   │   ├── models/              # User, CareerRole, JobPosting, etc.
│   │   ├── routes/              # health, auth, profile, dashboard, careers, jobs, applications
│   │   ├── services/            # sarvamClient.ts, aiOutput.ts, jobScheduler.ts, etc.
│   │   ├── utils/               # auth.ts (bcrypt, JWT signing/verification, cookie helpers)
│   │   └── modules/
│   │       ├── repolens/        # github, analyze, graph, mermaid, overview, architecture, slides, jobs, models, routes, sarvam
│   │       └── speakflow/       # core, rehearse, debate, language, soft-skills, community, vocabulary
│   └── tests/                   # Vitest + Supertest suites
└── frontend/
    ├── package.json             # React 19 + Vite + Vitest scripts & dependencies
    ├── tsconfig.json            # Strict TypeScript config (noEmit)
    ├── vite.config.ts           # Vite dev proxy (/api -> 127.0.0.1:5000) & Vitest config
    ├── vercel.json              # Optional legacy Vercel rewrite config
    ├── .env.example             # Frontend public env placeholder (VITE_API_BASE_URL)
    └── src/
        ├── services/            # Typed API clients (repolensApi, speakFlowCoreApi, etc.)
        └── components/workspace/
            ├── RepoLensPanel.tsx
            ├── RepoArchitectureView.tsx
            ├── SpeakFlowShell.tsx
            └── repolens/        # Header, Overview, Explore, Health, Pitch, Digest, Slides, DirectoryExplorer, ErrorBoundary
```

---

## 9. Local Setup & Installation

### Prerequisites
- **Node.js** `>= 20.0.0` and **npm**
- A **MongoDB Atlas** cluster (or local MongoDB URI)
- A **Sarvam AI API key** (backend only)

### 1. Clone the repository
```bash
git clone https://github.com/justsamridhi/CareerOS.git
cd CareerOS
```

### 2. Install dependencies

**Windows (PowerShell):**
```powershell
Set-Location E:\CareerOS\backend
npm install

Set-Location E:\CareerOS\frontend
npm install
```

**macOS / Linux:**
```bash
cd backend && npm install
cd ../frontend && npm install
```

### 3. Configure environment variables
Copy `.env.example` to `.env` in both `backend/` and `frontend/`, and fill in your real values locally (never commit `.env`).

**Windows (PowerShell):**
```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

**macOS / Linux:**
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

### 4. Start backend and frontend (two terminals)

**Terminal 1 — Backend (`http://localhost:5000`):**
```bash
cd backend
npm run dev
```

**Terminal 2 — Frontend (`http://localhost:5173`, proxies `/api` to `127.0.0.1:5000`):**
```bash
cd frontend
npm run dev
```

### 5. Run tests & production builds

**Windows (PowerShell — runs everything and writes `verify.log`):**
```powershell
Set-Location E:\CareerOS
.\verify.ps1
```

**Individual commands (any OS):**
```bash
cd backend && npm run typecheck && npm run test && npm run build
cd ../frontend && npm run typecheck && npm run test && npm run build
```

---

## 10. Environment Variables

> **Never commit `.env` files or real credentials.** See [backend/.env.example](file:///E:/CareerOS/backend/.env.example) and [frontend/.env.example](file:///E:/CareerOS/frontend/.env.example) for templates.

### Backend (`backend/.env` / Render Environment)

| Variable | Required | Purpose | Where to Obtain / Configure |
|----------|----------|---------|-----------------------------|
| `NODE_ENV` | Yes (prod) | `development`, `test`, or `production` | Set `production` on Render |
| `PORT` | No | HTTP listen port (default `5000`) | Local or Render environment |
| `TRUST_PROXY_HOPS` | No | Proxy hops for `trust proxy` (default `1`) | Verify against live proxy chain after deploy |
| `CLIENT_ORIGIN` | Yes (prod) | Exact frontend origin allowed by CORS & CSRF check | Exact `https://` frontend URL (no trailing slash) |
| `MONGODB_URI` | Yes (prod) | MongoDB Atlas connection string | MongoDB Atlas → Connect |
| `JWT_SECRET` | Yes (prod) | Signing secret for JWT cookies (≥32 chars in prod) | Generate cryptographically random string |
| `JWT_EXPIRES_IN` | No | JWT expiration (default `1d`) | e.g. `1d` |
| `COOKIE_SECRET` | Yes (prod) | Cookie signing secret (≥32 chars in prod) | Generate cryptographically random string |
| `SARVAM_API_KEY` | Yes (for AI) | Backend-only Sarvam AI API key | Sarvam AI Dashboard |
| `SARVAM_MODEL` | No | Reasoning model (default `sarvam-105b`) | Leave default unless upgrading |
| `SARVAM_CONVERSATION_MODEL` | No | Conversation model (default `sarvam-105b-conversations`) | Leave default |
| `SARVAM_EMBEDDING_MODEL` | No | Semantic embedding model (default `embeddinggemma-2`) | Leave default |
| `SARVAM_TTS_MODEL` | No | SpeakFlow TTS model (default `bulbul:v4-flash`; RepoLens uses `bulbul:v3`) | Leave default |
| `SARVAM_STT_MODEL` | No | Speech-to-text model (default `saaras:v4`) | Leave default |
| `GITHUB_TOKEN` | Optional | Increases GitHub API rate limit for RepoLens | GitHub Personal Access Token (read-only public) |
| `LIVEKIT_URL` | Optional | LiveKit WebRTC server URL | LiveKit Cloud |
| `LIVEKIT_API_KEY` | Optional | LiveKit API key | LiveKit Cloud |
| `LIVEKIT_API_SECRET` | Optional | LiveKit API secret (backend only) | LiveKit Cloud |
| `N8N_WEBHOOK_BASE_URL` | Optional | Base URL for n8n workflow triggers | Self-hosted or n8n Cloud |
| `N8N_WEBHOOK_SECRET` | Optional | HMAC secret (≥16 chars) for n8n webhooks | Generate random secret |

### Frontend (`frontend/.env` / Render Static Site)

| Variable | Required | Purpose |
|----------|----------|---------|
| `VITE_API_BASE_URL` | No | Leave **empty** locally (Vite proxy) and in production (Render `/api/*` same-origin rewrite so `SameSite=Lax` cookies work). |

---

## 11. API Overview

All API routes are mounted under `/api/v1` in [app.ts](file:///E:/CareerOS/backend/src/app.ts):

| Group | Prefix | Auth | Highlights |
|-------|--------|------|------------|
| **Health** | `/api/v1/health` | Public | `GET /` — returns `200` (`status: "ok"`) when MongoDB is connected, `503` (`status: "degraded"`) otherwise. |
| **Auth** | `/api/v1/auth` | Mixed | Register, login, logout (tokenVersion revocation), current session (`/me`). |
| **Profile & Dashboard** | `/api/v1/profile`, `/api/v1/dashboard` | Required | User profile, `selectedStartingRole`, and dashboard overview data. |
| **Careers** | `/api/v1/careers` | Mixed | Career catalogue, search/filters, saved careers, Role Match. |
| **Jobs & Applications** | `/api/v1/jobs`, `/api/v1/applications` | Required | Opportunity discovery and saved application prep. |
| **RepoLens** | `/api/v1/repolens` | Required | `POST /estimate`, `POST /analyze`, `GET /jobs/:id`, `POST /jobs/:id/cancel`, `GET /analyses`, `GET /analyses/:id`, `DELETE /analyses/:id`, `POST /analyses/:id/features`, `POST /analyses/:id/architecture`, `POST /analyses/:id/slides`, `POST /analyses/:id/pitch`, `PATCH /analyses/:id/pitch`, `POST /analyses/:id/pitch-feedback`, `POST /analyses/:id/answer`, `POST /speak`. |
| **SpeakFlow Core** | `/api/v1/speakflow` | Scoped | `POST/GET/DELETE /sessions`, `POST /sessions/:id/transcribe` (12 MB limit), `POST /sessions/:id/analyze`, debate & TTS routes. Public soft-skills scenario catalogue remains unauthenticated. |
| **SpeakFlow Modules** | `/api/v1/speakflow/{soft-skills,community,vocabulary,debate,rehearse}` | Required (except public catalogues) | Rehearsal briefs/reports, 1v1 & Live Rooms debates, FSRS-4.5 vocabulary decks, language exchange community. |

---

## 12. Database Design

CareerOS uses **MongoDB Atlas** with **Mongoose 9**. Key RepoLens & core relationships:

```mermaid
erDiagram
  USER ||--o{ REPO_ANALYSIS : owns
  USER ||--o{ REPO_JOB : starts
  USER ||--o{ DEFENCE_ATTEMPT : submits
  USER ||--o{ SPEAK_SESSION : practices
  REPO_ANALYSIS ||--o{ DEFENCE_ATTEMPT : evaluates
  REPO_ANALYSIS ||--o| REPO_JOB : produced_by
  REPO_CHUNK_CACHE {
    string contentHash UK
    string summary
    date createdAt
  }
```

- **`repolens_analyses`** (`RepoAnalysisModel`): unique index on `{ userId, owner, repo, commitSha, language, analyzerVersion }` (prevents stale cache reuse after analyser upgrades). Stores `facts` (including `directoryTree`), `summary`, `modules`, `slides`, `slidesV2`, `questions`, `digestText`, `mermaidDiagram`, `overview`, and `architectureDiagram`.
- **`repolens_chunk_cache`** (`RepoChunkCacheModel`): 14-day TTL cache keyed by versioned SHA-256 content hash.
- **`repolens_jobs`** (`RepoJobModel`): 24-hour TTL background job tracker (`queued | running | completed | failed | cancelled`).
- **`repolens_defences`** (`DefenceAttemptModel`): voice/text defence attempts (no raw audio stored), verdicts, and `sarvam-prism` scores.

---

## 13. Testing & Quality Assurance

Run the full suite locally:

- **Backend:** `cd backend && npm run typecheck && npm run test && npm run build`
  - Uses **Vitest** + **Supertest** (`backend/tests/`), including `health.test.ts`, `productionReadiness.test.ts`, `repolens.test.ts`, `repolensOverview.test.ts`, `repolensArchitecture.test.ts`, `repolensGraphV2.test.ts`, and `repolensSlidesV2.test.ts`.
- **Frontend:** `cd frontend && npm run typecheck && npm run test && npm run build`
  - Uses **Vitest** + **Testing Library** + **jsdom**, including `App.test.tsx`, `RepoLensOverview.test.tsx`, and unmocked lazy-load tests in `RepoArchitectureLazy.test.tsx`.
- **Combined (Windows):** `.\verify.ps1` writes all outputs and exit codes to `verify.log`.

---

## 14. Deployment Guide

CareerOS is configured for a **strictly free Render Blueprint** deployment using [render.yaml](file:///E:/CareerOS/render.yaml):

- **Backend (`careeros-backend`):** Render Web Service (`runtime: node`, `plan: free`, `rootDir: backend`, `buildCommand: npm ci --include=dev && npm run build`, `startCommand: npm start`, `healthCheckPath: /api/v1/health`).
- **Frontend (`careeros-frontend`):** Render Static Site (`runtime: static`, `rootDir: frontend`, `buildCommand: npm ci --include=dev && npm run build`, `staticPublishPath: dist`, `VITE_API_BASE_URL: ""`).
- **Same-origin routing:** `/api/*` rewrites to the exact Render backend hostname, followed by `/*` → `/index.html` SPA fallback.

Live frontend: **https://careeros-frontend-ky2a.onrender.com**

See [docs/RENDER_DEPLOYMENT.md](file:///E:/CareerOS/docs/RENDER_DEPLOYMENT.md) for the complete setup checklist, MongoDB Atlas index check, manual `sync: false` secrets, smoke tests, and rollback instructions.

> *Note:* Render free web services spin down after inactivity, so the first request after idle takes a few seconds to wake up.

---

## 15. Security & Best Practices

**Implemented:**
- Passwords hashed with `bcrypt` (12 salt rounds).
- HS256 JWT stored in `httpOnly`, `SameSite=Lax` cookies (`secure: true` in production) with `tokenVersion` revocation on logout.
- `csrfOriginCheck` middleware validates `Origin` against exact `CLIENT_ORIGIN` on state-changing requests.
- `helmet` security headers, exact-origin `cors` with `credentials: true`, and `express-rate-limit` (IPv6-safe `ipKeyGenerator`).
- **Endpoint-scoped JSON body limits:** global limit stays at **`1mb`**, with larger parsers scoped strictly before the global parser on:
  - `POST /api/v1/repolens/analyses/:id/answer` (`4mb`)
  - `POST /api/v1/repolens/analyses/:id/pitch-feedback` (`4mb`)
  - `POST /api/v1/speakflow/sessions/:id/transcribe` (`12mb`)
- Production env validation fails fast if `MONGODB_URI`, `JWT_SECRET` (≥32 chars), or `COOKIE_SECRET` (≥32 chars) is missing.
- RepoLens never executes analysed repository code, skips secret files during ingestion, wraps repo content in `<untrusted_data>` delimiters against prompt injection, and masks sensitive values in Code Digest previews.
- Safe production 500 logging (error name, method, path, timestamp — never bodies, headers, keys, or tokens).

**Known limitations:**
- RepoLens background jobs run in-process (no Redis/BullMQ queue).
- Rate limiting is in-memory per instance.
- `TRUST_PROXY_HOPS` defaults to `1` and should be verified against the live Render rewrite proxy chain.

---

## 16. Roadmap & Status

- **Completed:** Authentication & onboarding, Career Explorer & Role Match, Job Simulator integration, Live Opportunities & Easy Apply prep, SpeakFlow Rehearse & AI Debate, RepoLens end-to-end (Overview, Explore, Health, Pitch practice, Architecture `Layered`/`Directories`/`Files`, Code Digest, Slides V2/V3 branded PDF/PNG/JSON, Voice Interview), Render Blueprint (`render.yaml`).
- **Optional / Requires external keys:** LiveKit Live Rooms, `GITHUB_TOKEN` higher rate limits, n8n workflow webhooks.
- **Planned / Future:** AI Companion, Career Vault, native `.pptx` slide export (`pptxgenjs`), dynamic follow-up interview questions via `sarvam-105b-conversations`, Redis/BullMQ queue if scaling to multiple backend instances.

---

## 17. Contributing

1. Fork the repository: `https://github.com/justsamridhi/CareerOS`.
2. Create a feature branch: `git checkout -b feat/your-feature`.
3. Keep changes focused and never commit `.env` files, credentials, or logs.
4. Run `npm run typecheck`, `npm run test`, and `npm run build` in both `backend/` and `frontend/`.
5. Open a Pull Request describing what changed and how you verified it.

---

## 18. License & Acknowledgements

- **License:** No `LICENSE` file is currently present in this repository. All rights remain with the repository owner until a license is added.
- **Acknowledgements:** Built with **Sarvam AI** (`sarvam-105b`, `sarvam-105b-conversations`, `embeddinggemma-2`, `sarvam-prism`, `sarvam-translate:v1`, `saaras:v4`, `bulbul:v3`, `bulbul:v4-flash`), **MongoDB Atlas**, **Render**, **React**, **Vite**, **React Flow (`@xyflow/react`)**, **ELK (`elkjs`)**, and **LiveKit**.
