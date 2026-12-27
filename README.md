<p align="center">
  <img src="frontend/logo.png" alt="CareerOS logo" width="112" />
</p>

<h1 align="center">CareerOS</h1>

<p align="center">
  <strong>Try the real job before you commit to the career.</strong>
</p>

<p align="center">
  A full-stack career exploration, workplace simulation, multilingual AI coaching, and codebase-understanding platform built with <strong>React 19</strong>, <strong>Express 5</strong>, <strong>TypeScript</strong>, <strong>MongoDB Atlas</strong>, and <strong>Sarvam AI</strong>.
</p>

<p align="center">
  <a href="https://careeros-frontend-ky2a.onrender.com"><strong>Live App</strong></a> &nbsp;·&nbsp;
  <a href="https://github.com/justsamridhi/CareerOS"><strong>GitHub</strong></a> &nbsp;·&nbsp;
  <a href="docs/RENDER_DEPLOYMENT.md"><strong>Deployment Guide</strong></a> &nbsp;·&nbsp;
  <a href="#quick-start"><strong>Quick Start</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-0B2545?style=flat-square&logo=react&logoColor=DCEBF5" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite-8-2E6F9E?style=flat-square&logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-0B2545?style=flat-square&logo=typescript&logoColor=DCEBF5" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Express-5-2E6F9E?style=flat-square&logo=express&logoColor=white" alt="Express 5" />
  <img src="https://img.shields.io/badge/MongoDB_Atlas-Mongoose_9-0B2545?style=flat-square&logo=mongodb&logoColor=DCEBF5" alt="MongoDB Atlas and Mongoose 9" />
  <img src="https://img.shields.io/badge/Sarvam_AI-11_Languages-2E6F9E?style=flat-square" alt="Sarvam AI" />
  <img src="https://img.shields.io/badge/Deploy-Render_Free_Tier-0B2545?style=flat-square&logo=render&logoColor=DCEBF5" alt="Render Free Tier" />
</p>

---

## Table of Contents

- [Why CareerOS?](#why-careeros)
- [Platform Modules](#platform-modules)
- [Sarvam AI Architecture](#sarvam-ai-architecture)
- [System Architecture](#system-architecture)
- [Tech Stack](#tech-stack)
- [Quick Start](#quick-start)
- [Project Structure](#project-structure)
- [Environment Variables](#environment-variables)
- [API Surface](#api-surface)
- [Security & Reliability](#security--reliability)
- [Deployment](#deployment)
- [Contributing](#contributing)
- [License & Acknowledgements](#license--acknowledgements)

---

## Why CareerOS?

Students and early-career builders rarely get a safe place to **experience real work**, **practise speaking clearly**, and **defend what they have built** before facing interviews. CareerOS brings those pieces into one calm, connected workspace:

| Problem | How CareerOS Helps |
| :--- | :--- |
| **Choosing a career blind** | Explore roles, inspect skill gaps, and test day-to-day scenarios inside **Job Simulator** using your saved target role. |
| **Scattered interview & soft-skills prep** | Practise realistic conversations, debates, and feedback in **SpeakFlow** and the **AI Companion**. |
| **English-only practice tools** | Speak and practise naturally across **11 Indian languages** and code-mixed speech powered by **Sarvam AI**. |
| **Hard-to-explain GitHub projects** | Turn any public repository into a validated architecture diagram, code digest, branded slide deck, and voice defense session in **RepoLens**. |
| **Unclear personal brand** | Work through 9 guided workbook activities to generate an editable **Personal Brand Profile** grounded strictly in your own answers. |

---

## Platform Modules

<table>
  <thead>
    <tr>
      <th width="22%">Module</th>
      <th width="14%">Status</th>
      <th>What You Can Do</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>AI Companion</strong><br/><code>/companion</code></td>
      <td><strong>Live</strong></td>
      <td>Dedicated full-screen multilingual personal-development &amp; voice companion with the interactive dotted <code>LiquidGlassBackground</code>, animated cursor-aware cat mascot, and a <strong>semi-circular clock-inspired floating navigation dock</strong> (<code>Voice</code>, <code>Personal Brand</code>, <code>Content Studio</code>, <code>History</code>) plus contextual Personal Brand sub-navigation (<code>Brand Journey</code>, <code>Communication Lab</code>, <code>Emotional Intelligence</code>, <code>Real-World Practice</code>). <strong>Content Studio</strong> adds use-case presets, local media preview, 4-stage pipeline status, explicit consent, and real Sarvam Dubbing API exports. <strong>History</strong> supports search, drafts, JSON export, and Delete All.</td>
    </tr>
    <tr>
      <td><strong>Personal Brand Builder</strong><br/><code>/brand-builder</code></td>
      <td><strong>Live</strong></td>
      <td>Standalone and embedded 2-phase workbook (9 original activities covering strengths, values, X Factor, identity reflection, presence, storytelling, elevator pitch, bio, and action plan) with voice input, Sarvam AI coaching feedback, and an editable Brand Profile.</td>
    </tr>
    <tr>
      <td><strong>RepoLens</strong><br/><code>/workspace</code></td>
      <td><strong>Live</strong></td>
      <td>Public GitHub repository analyser that never executes repo code. Features Overview + Details drawer, interactive <strong>Architecture</strong> diagrams (<code>Layered</code> / <code>Directories</code> + Mermaid, SVG &amp; PNG export), <strong>Impact</strong> viewer, Gitingest-style <strong>Code Digest</strong> with secret masking, <strong>Slides</strong> (PDF via <code>jspdf</code>, PPTX via <code>pptxgenjs</code>, PNG, JSON), and voice defense interview practice.</td>
    </tr>
    <tr>
      <td><strong>SpeakFlow</strong><br/><code>/workspace</code></td>
      <td><strong>Live</strong><br/><em>(LiveKit opt.)</em></td>
      <td>Workplace communication rehearsal (editable briefs, goals, quoted feedback, retry) and 1v1 AI Debate. Live audio rooms connect to LiveKit Cloud when configured. Vocabulary decks (FSRS-4.5) and language-exchange routes are also preserved under <code>/api/v1/speakflow/*</code>.</td>
    </tr>
    <tr>
      <td><strong>Career Explorer &amp; Role Match</strong></td>
      <td><strong>Live</strong></td>
      <td>Search and filter curated roles, inspect skill-gap breakdowns, save careers, and run semantic Role Match (<code>embeddinggemma-2</code> + <code>sarvam-105b</code> with deterministic fallback). Selected roles persist to <strong>Job Simulator</strong>.</td>
    </tr>
    <tr>
      <td><strong>Job Simulator &amp; Opportunities</strong></td>
      <td><strong>Live</strong></td>
      <td>Loads your saved starting role from MongoDB for realistic role-specific tasks, alongside opportunity discovery and copy-ready application prep.</td>
    </tr>
    <tr>
      <td><strong>Auth &amp; AI Profile Import</strong></td>
      <td><strong>Live</strong></td>
      <td>Bcrypt + <code>httpOnly</code> JWT cookies with token revocation, CSRF origin checks, and a single <em>From Chat</em> onboarding workflow where Sarvam AI extracts pasted ChatGPT/Claude notes into your editable profile.</td>
    </tr>
    <tr>
      <td><strong>Career Vault</strong></td>
      <td><em>Planned</em></td>
      <td>Dashboard preview card reserved for future artifact/portfolio storage.</td>
    </tr>
  </tbody>
</table>

---

## Sarvam AI Architecture

CareerOS uses **Sarvam AI** as its core multilingual reasoning and voice infrastructure — all called strictly from the Express backend (API keys never touch the browser).

| Capability | Sarvam Model / API | Where It Is Used |
| :--- | :--- | :--- |
| **Reasoning & Structured JSON** | `sarvam-105b` | Role Match explanations, RepoLens summaries & architecture proposals, Brand/Curriculum coaching feedback, AI Profile Import |
| **Multi-turn Dialogue** | `sarvam-105b-conversations` | AI Companion Voice turns, SpeakFlow Rehearse & Debate, RepoLens interview follow-ups |
| **Speech-to-Text (STT)** | `saaras:v4` | Companion Voice & workbook mic input, SpeakFlow transcription, RepoLens voice answers |
| **Text-to-Speech (TTS)** | `bulbul:v4-flash` / `bulbul:v3` | Companion multilingual replies (exact target `language_code` per language), SpeakFlow, RepoLens (`bulbul:v3`) |
| **Verification & Ranking** | `sarvam-prism` | RepoLens architecture verb checks, important file ranking, and defense answer grading |
| **Semantic Embeddings** | `embeddinggemma-2` | Role Match semantic similarity |
| **Translation** | `mayura:v1` / `sarvam-translate:v1` | Optional side-by-side translation in Companion exercises (never overwrites original responses) |
| **Media Localization** | Sarvam Dubbing API (`/dubbing/jobs`) | Multilingual Intro Studio inside Companion (`editor_flow: false`, direct browser upload to signed URL) |

> **Note:** Companion voice uses our modular Sarvam **REST pipeline** (`saaras:v4` → `sarvam-105b-conversations` → `bulbul:v4-flash`) across 11 languages (`en-IN`, `hi-IN`, `bn-IN`, `gu-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `od-IN`, `pa-IN`, `ta-IN`, `te-IN`). Bundled **Sarvam Voice Agents** (`@sarvam/voice-agents-sdk`) is **not** currently integrated. Live end-to-end audio verification per language requires running the opt-in script `backend/src/scripts/verifyCompanionLanguages.ts`.

---

## System Architecture

```mermaid
flowchart TB
  User["User (Browser)"] --> FE["Frontend: React 19 + Vite 8 + Tailwind v4<br/>(Render Static Site)"]
  FE -->|"Same-origin /api/* rewrite<br/>(httpOnly cookie)"| BE["Backend: Express 5 + TypeScript<br/>(Render Web Service)"]

  subgraph Core["Backend Core"]
    MW["Helmet · CORS · CSRF Origin Check · Rate Limit · Zod"]
    Auth["HS256 JWT + bcrypt (12 rounds) + tokenVersion"]
    Routes["Modules: auth · profile · careers · jobs · applications<br/>companion · brand · speakflow · repolens"]
    Jobs["In-process Async Scheduler (RepoLens)"]
  end

  BE --> MW --> Auth --> Routes
  Routes --> Jobs

  Routes --> DB[("MongoDB Atlas<br/>(Mongoose 9)")]
  Jobs --> DB

  Routes --> Sarvam["Sarvam AI APIs<br/>105B · Conversations · Saaras v4 · Bulbul · Prism<br/>EmbeddingGemma-2 · Translate · Dubbing"]
  Jobs --> GitHub["GitHub API / Tarball<br/>(read-only, never executes repo code)"]
  Routes -.->|"Optional"| LiveKit["LiveKit Cloud (Live Rooms)"]
  Routes -.->|"Optional"| N8N["n8n Webhooks"]
```

```mermaid
flowchart LR
  A["Landing / Auth"] --> B["AI Profile Import<br/>(Onboarding)"]
  B --> C["Dashboard"]
  C --> D["AI Companion<br/>(/companion)"]
  C --> E["Brand Builder<br/>(/brand-builder)"]
  C --> F["Career Explorer<br/>& Role Match"]
  F -->|"Saves target role"| G["Job Simulator"]
  C --> H["SpeakFlow &<br/>RepoLens"]
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, TypeScript 5.8, Tailwind CSS v4, React Router 8, Zustand, React Hook Form, Zod, Lucide React |
| **Diagrams & Exports** | `@xyflow/react`, `elkjs`, `jspdf`, `pptxgenjs` |
| **Realtime Audio (opt.)** | `livekit-client`, `@livekit/components-react` |
| **Backend** | Node.js `>= 20`, Express 5, TypeScript 5.8, Zod, Helmet, CORS, `express-rate-limit` |
| **Database & Auth** | MongoDB Atlas, Mongoose 9, `bcrypt`, `jsonwebtoken`, `cookie-parser` |
| **Testing** | Vitest, Supertest, Testing Library, `jsdom` |
| **Deployment** | Render Blueprint (`render.yaml`) — Free Web Service + Static Site with same-origin `/api/*` rewrite |

---

## Quick Start

### Prerequisites
- **Node.js** `>= 20.0.0` and **npm**
- A **MongoDB Atlas** URI (or local MongoDB)
- A **Sarvam AI API key** (backend only)

### 1. Clone & install
```bash
git clone https://github.com/justsamridhi/CareerOS.git
cd CareerOS

cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure environment files
Never commit `.env` files or secrets.

```powershell
# Windows (PowerShell)
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```
```bash
# macOS / Linux
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

### 3. Run locally (two terminals)
```bash
# Terminal 1 — Backend (http://localhost:5000)
cd backend && npm run dev

# Terminal 2 — Frontend (http://localhost:5173, proxies /api -> 127.0.0.1:5000)
cd frontend && npm run dev
```

### 4. Verify (typecheck, tests & production builds)
```powershell
# Windows — runs full suite and writes verify.log
.\verify.ps1
```
```bash
# Any OS
cd backend && npm run typecheck && npm test && npm run build
cd ../frontend && npm run typecheck && npm test && npm run build
```

---

## Project Structure

<details>
<summary><strong>Click to expand repository tree</strong></summary>

```text
CareerOS/
├── render.yaml                      # Free-tier Render Blueprint (backend + frontend)
├── verify.ps1                       # Local verification script -> verify.log
├── README.md
├── docs/
│   ├── RENDER_DEPLOYMENT.md         # Render deployment & troubleshooting guide
│   ├── DEPLOYMENT.md                # General production checklist
│   └── repolens-*.md                # RepoLens requirements, test cases & report
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   ├── src/
│   │   ├── server.ts                # DB bootstrap, HTTP server, scheduler, graceful shutdown
│   │   ├── app.ts                   # Security middleware, scoped JSON parsers, route mounts
│   │   ├── config/                  # env.ts (Zod validation), db.ts
│   │   ├── middleware/              # requireAuth, csrfOriginCheck, errorHandler
│   │   ├── models/                  # User, CareerRole, JobPosting, etc.
│   │   ├── routes/                  # health, auth, profile, dashboard, careers, jobs, applications
│   │   ├── services/                # sarvamClient.ts, aiOutput.ts, jobScheduler.ts
│   │   ├── scripts/                 # verifyCompanionLanguages.ts (opt-in live test)
│   │   └── modules/
│   │       ├── companion/           # Voice pipeline, 18-exercise curriculum, coaching engine, drafts, history, dubbing
│   │       ├── brand/               # 9 workbook activities, BrandProgressModel, BrandProfileModel
│   │       ├── repolens/            # tarball/github, static analysis, graph, mermaid, overview, architecture, slides, jobs
│   │       └── speakflow/           # core, rehearse, debate, language registry, soft-skills, vocabulary, community
│   └── tests/                       # Vitest + Supertest suites (mocked, zero API credits)
└── frontend/
    ├── .env.example
    ├── package.json
    ├── vite.config.ts               # Vite dev proxy (/api -> 127.0.0.1:5000) & Vitest config
    └── src/
        ├── App.tsx                  # Lazy-loaded routes with ProtectedRoute / GuestOnlyRoute
        ├── services/                # Typed API clients (companionApi, brandApi, repolensApi, speakFlowCoreApi, etc.)
        ├── pages/                   # Landing, Auth, Onboarding, Dashboard, Workspace, Companion, BrandBuilder
        └── components/
            ├── companion/           # CompanionCat, CompanionFloatingDock, CurriculumLabView, ContentStudioView, CompanionHistoryView, SharedVoiceControls
            └── workspace/           # RepoLensPanel, RepoArchitectureView, SpeakFlowShell, repolens/*
```

</details>

---

## Environment Variables

<details>
<summary><strong>Click to expand backend &amp; frontend configuration reference</strong></summary>

### Backend (`backend/.env` / Render Web Service)

| Variable | Required | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | Prod | `development`, `test`, or `production` |
| `PORT` | No | Server port (default `5000`) |
| `TRUST_PROXY_HOPS` | No | Express `trust proxy` hops (default `1`) |
| `CLIENT_ORIGIN` | Prod | Exact `https://` frontend origin (no trailing slash) for CORS & CSRF |
| `MONGODB_URI` | Prod | MongoDB Atlas connection string |
| `JWT_SECRET` | Prod | Random signing secret (`>= 32` chars in prod) |
| `JWT_EXPIRES_IN` | No | JWT expiry (default `1d`) |
| `COOKIE_SECRET` | Prod | Random cookie signing secret (`>= 32` chars in prod) |
| `SARVAM_API_KEY` | For AI | Backend-only Sarvam AI API key |
| `SARVAM_MODEL` | No | Default: `sarvam-105b` |
| `SARVAM_CONVERSATION_MODEL` | No | Default: `sarvam-105b-conversations` |
| `SARVAM_EMBEDDING_MODEL` | No | Default: `embeddinggemma-2` |
| `SARVAM_TTS_MODEL` | No | Default: `bulbul:v4-flash` |
| `SARVAM_STT_MODEL` | No | Default: `saaras:v4` |
| `GITHUB_TOKEN` | Optional | Increases GitHub API rate limit for RepoLens |
| `LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | Optional | Enables SpeakFlow Live Rooms |
| `N8N_WEBHOOK_BASE_URL` / `N8N_WEBHOOK_SECRET` | Optional | Enables n8n webhook triggers |

### Frontend (`frontend/.env` / Render Static Site)

| Variable | Required | Description |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | No | Leave **empty** locally (Vite proxy) and in production (Render same-origin `/api/*` rewrite for `SameSite=Lax` cookies). |

</details>

---

## API Surface

All endpoints are mounted under `/api/v1` in [app.ts](file:///E:/CareerOS/backend/src/app.ts):

| Prefix | Purpose |
| :--- | :--- |
| `/api/v1/health` | Public health check (`200` when MongoDB connected, `503` degraded) |
| `/api/v1/auth` | Signup, login, logout (`tokenVersion` revocation), session verification (`/me`) |
| `/api/v1/profile` · `/api/v1/dashboard` | User profile, Sarvam AI Profile Import, `selectedStartingRole`, dashboard summary |
| `/api/v1/careers` · `/api/v1/jobs` · `/api/v1/applications` | Career explorer, Role Match, job discovery, application prep |
| `/api/v1/companion` | Languages, usage, overview, sessions, voice, 18-exercise curriculum & progress, translation, drafts, history/export/delete, Sarvam Dubbing jobs |
| `/api/v1/brand` | 9 Personal Brand activities, progress, voice transcription, coaching feedback, editable Brand Profile |
| `/api/v1/repolens` | Estimate, analyze, job polling/cancel, analyses CRUD, features, architecture, impact, slides, pitch, defense answers, TTS |
| `/api/v1/speakflow` | Sessions, transcription, analysis, Rehearse, Debate, vocabulary decks, soft skills, community |

---

## Security & Reliability

- **Auth & Sessions:** `bcrypt` (12 rounds), HS256 JWT in `httpOnly`, `SameSite=Lax` cookies (`secure: true` in prod), `tokenVersion` revocation on logout, exact-origin `csrfOriginCheck`.
- **Scoped Payload Limits:** Global JSON limit stays at **`1mb`**; larger parsers are scoped strictly before it on voice/audio routes (`4mb` RepoLens answer & pitch-feedback, `8mb` Companion/Brand voice, `12mb` SpeakFlow transcribe).
- **Privacy by Design:** Zero raw audio or uploaded video bytes are stored in MongoDB. Sensitive workbook/EQ reflections are user-scoped with individual delete, JSON export, and confirmed Delete All.
- **Untrusted Input Safety:** RepoLens never executes analysed repository code, skips secret files, masks tokens in Code Digest, and wraps repository/user excerpts in untrusted-data delimiters before calling LLMs.
- **Consistent Sarvam Error Mapping:** Explicit internal codes for quota (`402`), auth (`401`/`403`), bad request (`400`), rate limits (`429`), and upstream failures (`5xx`) without leaking keys or provider headers.

---

## Deployment

CareerOS deploys on **Render's free tier** via the root [render.yaml](file:///E:/CareerOS/render.yaml) Blueprint:

- **Backend:** `careeros-backend` (Node Web Service, `plan: free`, health check `/api/v1/health`)
- **Frontend:** `careeros-frontend` (Static Site, `VITE_API_BASE_URL=""`, `/api/*` rewritten to the exact backend hostname so `SameSite=Lax` cookies remain same-origin)

Live app: **https://careeros-frontend-ky2a.onrender.com**  
Full setup & troubleshooting: [docs/RENDER_DEPLOYMENT.md](file:///E:/CareerOS/docs/RENDER_DEPLOYMENT.md)

> Free Render web services spin down after inactivity; the first request after idle may take a few seconds to wake.

---

## Contributing

1. Fork [justsamridhi/CareerOS](https://github.com/justsamridhi/CareerOS).
2. Create a branch: `git checkout -b feat/your-change`.
3. Keep changes focused and never commit `.env` files, API keys, or logs.
4. Run `npm run typecheck`, `npm test`, and `npm run build` in both `backend/` and `frontend/`.
5. Open a Pull Request describing your changes and verification results.

---

## License & Acknowledgements

No `LICENSE` file is currently present in this repository; all rights remain with the repository owner until one is added.

Built with **Sarvam AI**, **MongoDB Atlas**, **Render**, **React**, **Vite**, **React Flow (`@xyflow/react`)**, **ELK (`elkjs`)**, and **LiveKit**.
