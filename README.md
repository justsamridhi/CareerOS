<p align="center">
  <img src="frontend/logo.png" alt="CareerOS logo" width="116" />
</p>

<h1 align="center">CareerOS</h1>

<p align="center">
  <strong>Try the real job before you commit to the career.</strong>
</p>

<p align="center">
  A multilingual career exploration, workplace simulation, AI personal-growth companion, and GitHub codebase-intelligence platform — with <strong>Sarvam AI</strong> at the heart of every workflow.
</p>

<p align="center">
  <a href="https://careeros-frontend-ky2a.onrender.com"><strong>🌐 Live App</strong></a> &nbsp;·&nbsp;
  <a href="https://github.com/justsamridhi/CareerOS"><strong>💻 GitHub</strong></a> &nbsp;·&nbsp;
  <a href="#-quick-start-for-judges"><strong>🚀 Quick Start</strong></a> &nbsp;·&nbsp;
  <a href="#-sarvam-ai-stack--deep-integration"><strong>🧠 Sarvam Stack</strong></a> &nbsp;·&nbsp;
  <a href="#-system-architecture"><strong>🏗️ Architecture</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Sarvam_AI-8_Models_%26_APIs-0B2545?style=for-the-badge" alt="Sarvam AI 8 Models and APIs" />
  <img src="https://img.shields.io/badge/Indian_Languages-11_Supported-2E6F9E?style=for-the-badge" alt="11 Indian Languages" />
  <img src="https://img.shields.io/badge/React_19_+_Express_5-TypeScript-0B2545?style=for-the-badge" alt="React 19 and Express 5" />
  <img src="https://img.shields.io/badge/MongoDB_Atlas-Mongoose_9-2E6F9E?style=for-the-badge" alt="MongoDB Atlas" />
</p>

---

> ### Hackathon Submission Snapshot
> | Field | Details |
> | :--- | :--- |
> | **Project** | **CareerOS** — Multilingual Career, Personal Growth & Project-Defense Platform |
> | **Track** | *\<Add your chosen Sarvam Year-End Hackathon track\>* |
> | **Live App** | https://careeros-frontend-ky2a.onrender.com *(Render free tier wakes in ~20–30s after idle)* |
> | **Repository** | https://github.com/justsamridhi/CareerOS |
> | **Demo Video** | *\<Add your demo video link before Dec 30, 2026 12:00 AM IST\>* |
> | **Contact** | [guptasamridhi242@gmail.com](mailto:guptasamridhi242@gmail.com) |

---

## Table of Contents

1. [The Problem & Why It Matters](#-the-problem--why-it-matters)
2. [What Makes CareerOS Original](#-what-makes-careeros-original)
3. [Sarvam AI Stack & Deep Integration](#-sarvam-ai-stack--deep-integration)
4. [Indian Languages Supported](#-indian-languages-supported)
5. [Core Features (End-to-End)](#-core-features-end-to-end)
6. [System Architecture](#-system-architecture)
7. [How It Works (User & AI Flow)](#-how-it-works-user--ai-flow)
8. [Tech Stack](#-tech-stack)
9. [Quick Start for Judges](#-quick-start-for-judges)
10. [Environment Variables](#-environment-variables)
11. [Project Structure](#-project-structure)
12. [API Surface](#-api-surface)
13. [Security, Privacy & Reliability](#-security-privacy--reliability)
14. [Deployment & Honest Status](#-deployment--honest-status)
15. [Team](#-team)

---

## 🎯 The Problem & Why It Matters

Entering a new year, millions of students, fresh graduates, and early-career builders want to **choose the right career, speak with confidence, and stand out in interviews**. Yet most tools fail them in the same ways:

| Real-World Problem | How CareerOS Solves It |
| :--- | :--- |
| **Choosing careers blind** | Explore real roles, inspect skill gaps, and test role-specific tasks in **Job Simulator** using your saved target role. |
| **English-only prep tools** | Speak, reflect, get coaching feedback, and dub intro videos across **11 Indian languages** and code-mixed speech. |
| **Generic chatbot advice** | Structured frameworks (**Personal Brand**, **Burger Model**, **Bloom's Taxonomy**, **Thomas-Kilmann** conflict styles) with grounded, quoted feedback. |
| **Struggling to explain GitHub projects** | **RepoLens** turns any public repo into a code-proven architecture diagram, code digest, branded slide deck (`PDF`/`PPTX`), and voice defense practice. |
| **Scattered workflow** | One cohesive workspace uniting discovery, simulation, speaking, personal branding, multilingual video localization, and project defense. |

---

## ✨ What Makes CareerOS Original

- **Deterministic + AI hybrid intelligence:** In **RepoLens**, AST static analysis builds the ground truth (files, routes, imports, models); **Sarvam 105B** proposes meaningful architecture groups and summaries; **Sarvam Prism** verifies every edge verb against actual code snippets — zero invented links.
- **Voice-native, India-first personal growth:** Our **AI Companion** pairs an interactive cursor-aware cat mascot and a **clock-inspired semi-circular floating navigation dock** with a complete 11-language voice pipeline (`Saaras v4 → Sarvam 105B Conversations → Bulbul v4 Flash`).
- **One connected journey, not isolated demos:** Selecting a career in **Career Explorer** persists into **Job Simulator**; completing the **Personal Brand Workbook** builds an editable profile; **Content Studio** turns a student's intro clip into multilingual versions using the real **Sarvam Dubbing API**.

---

## 🧠 Sarvam AI Stack & Deep Integration

Sarvam AI is **not** a single API call in CareerOS — it powers **8 distinct capabilities** across the entire platform, all executed strictly from the Express backend so API keys never reach the browser.

| # | Sarvam Model / API | Role in CareerOS | Where It Lives |
| :-: | :--- | :--- | :--- |
| **1** | **`sarvam-105b`** | Core reasoning, structured JSON generation, Role Match explanations, RepoLens summaries & architecture proposals, Brand/EQ/Communication coaching feedback, AI Profile Import | `sarvamClient.ts`, `repolens/`, `brand/`, `companion/`, `profile/` |
| **2** | **`sarvam-105b-conversations`** | Stateful multi-turn dialogue for AI Companion Voice turns, SpeakFlow Rehearse & 1v1 AI Debate, RepoLens interview follow-ups | `companion.service.ts`, `speakflow/`, `repolens/` |
| **3** | **`saaras:v4`** | Speech-to-Text (STT) with code-mixed & Indian-language support for Companion Voice, workbook mic input, SpeakFlow, and RepoLens voice answers | `companion.service.ts`, `brand.service.ts`, `speakflow/`, `repolens/` |
| **4** | **`bulbul:v4-flash`** | Natural Text-to-Speech (TTS) replies in Companion (using exact target `language_code` per language) and SpeakFlow | `companion.config.ts`, `companion.service.ts`, `speakflow/` |
| **5** | **`bulbul:v3`** | Voice interviewer prompts inside RepoLens project defense | `repolens/` |
| **6** | **`sarvam-prism`** | Verification & ranking — checks RepoLens architecture edge labels against code snippets, ranks important files, grades defense answers | `repolens/` |
| **7** | **`embeddinggemma-2`** | Semantic vector embeddings for Role Match skill/interest similarity (with deterministic fallback) | `careers/` |
| **8** | **`mayura:v1` / `sarvam-translate:v1`** | Optional side-by-side English translation in Companion exercises (never overwrites original user text) | `companion.routes.ts` |
| **9** | **Sarvam Dubbing API** (`/dubbing/jobs`) | Multilingual Content Studio — direct browser `PUT` upload to signed URL, live status polling, and localized video/audio export links (`editor_flow: false`) | `dubbing.service.ts`, `ContentStudioView.tsx` |

> **Honest Technical Note:**
> - Companion Voice uses our modular **Sarvam REST pipeline** (`saaras:v4 → sarvam-105b-conversations → bulbul:v4-flash`). Bundled **Sarvam Voice Agents** (`@sarvam/voice-agents-sdk`) is **not** currently integrated.
> - Shared error handling maps provider errors explicitly (`402` quota, `429` rate limit, `401/403` auth, `400` bad request, `5xx` upstream) without leaking API keys or internal headers.

---

## 🇮🇳 Indian Languages Supported

All **11 languages** are registered from a single source of truth in `backend/src/modules/companion/companion.config.ts`:

| Language | Native Name | Code | STT (`saaras:v4`) | Chat (`105B`) | TTS (`bulbul:v4-flash`) |
| :--- | :--- | :---: | :---: | :---: | :--- |
| English | English | `en-IN` | ✅ | ✅ | ✅ Native persona (`simran_en_customer`) |
| Hindi | हिन्दी | `hi-IN` | ✅ | ✅ | ✅ Native persona (`kavya_hi_conversational`) |
| Bengali | বাংলা | `bn-IN` | ✅ | ✅ | ✅ Cross-lingual (`bn-IN` code) |
| Gujarati | ગુજરાતી | `gu-IN` | ✅ | ✅ | ✅ Cross-lingual (`gu-IN` code) |
| Kannada | ಕನ್ನಡ | `kn-IN` | ✅ | ✅ | ✅ Cross-lingual (`kn-IN` code) |
| Malayalam | മലയാളം | `ml-IN` | ✅ | ✅ | ✅ Cross-lingual (`ml-IN` code) |
| Marathi | मराठी | `mr-IN` | ✅ | ✅ | ✅ Cross-lingual (`mr-IN` code) |
| Odia | ଓଡ଼ିଆ | `od-IN` | ✅ | ✅ | ✅ Cross-lingual (`od-IN` code) |
| Punjabi | ਪੰਜਾਬੀ | `pa-IN` | ✅ | ✅ | ✅ Cross-lingual (`pa-IN` code) |
| Tamil | தமிழ் | `ta-IN` | ✅ | ✅ | ✅ Cross-lingual (`ta-IN` code) |
| Telugu | తెలుగు | `te-IN` | ✅ | ✅ | ✅ Cross-lingual (`te-IN` code) |

> *Note:* Switching languages mid-session in Voice Companion resets the active conversation so replies and speech always stay strictly in the selected language. Automated unit tests mock provider calls (zero credits consumed); an opt-in live round-trip test script is provided at `backend/src/scripts/verifyCompanionLanguages.ts`.

---

## 🚀 Core Features (End-to-End)

<table>
  <thead>
    <tr>
      <th width="22%">Module</th>
      <th>What Users Can Actually Do</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>AI Companion</strong><br/><code>/companion</code></td>
      <td>Full-screen personal-development hub with interactive dotted <code>LiquidGlassBackground</code>, animated cursor-aware cat mascot, and a <strong>semi-circular clock-inspired floating navigation dock</strong> (<code>Voice</code>, <code>Personal Brand</code>, <code>Content Studio</code>, <code>History</code>).</td>
    </tr>
    <tr>
      <td><strong>Personal Brand &amp; Curriculum</strong><br/><code>/companion?tab=brand</code><br/><code>/brand-builder</code></td>
      <td>9 guided workbook activities + editable <strong>Personal Brand Profile</strong>, plus contextual labs for <strong>Communication</strong> (Burger Model, Bloom's Taxonomy, Active Listening, Constructive Feedback, Storytelling), <strong>Emotional Intelligence</strong> (awareness, empathy, Thomas-Kilmann conflict styles), and <strong>Real-World Practice</strong> — with voice input, coaching feedback, and opt-in translation.</td>
    </tr>
    <tr>
      <td><strong>Multilingual Content Studio</strong><br/><code>/companion?tab=studio</code></td>
      <td>Localize self-intros, project walkthroughs, interview openers, or concept explainers via the real <strong>Sarvam Dubbing API</strong>. Includes preset chips, local video/audio preview before upload, 4-stage pipeline status, explicit consent, direct signed-URL upload, status refresh, and export downloads.</td>
    </tr>
    <tr>
      <td><strong>RepoLens</strong><br/><code>/workspace?tab=repolens</code></td>
      <td>Analyse any public GitHub repo safely (never executes repo code). Includes Overview + Details drawer, interactive <strong>Architecture</strong> diagrams (<code>Layered</code> / <code>Directories</code> + Mermaid, SVG &amp; PNG export), <strong>Impact</strong> view, Gitingest-style <strong>Code Digest</strong> with secret masking, <strong>Slides</strong> (PDF via <code>jspdf</code>, PPTX via <code>pptxgenjs</code>), and voice defense interviews.</td>
    </tr>
    <tr>
      <td><strong>SpeakFlow</strong><br/><code>/workspace?tab=speakflow</code></td>
      <td>AI workplace communication rehearsal (editable briefs, quoted feedback, retry) and 1v1 AI Debate. Live audio rooms connect to LiveKit Cloud when configured. Vocabulary decks (FSRS-4.5) and community APIs are also built in.</td>
    </tr>
    <tr>
      <td><strong>Career Explorer &amp; Job Simulator</strong><br/><code>/workspace</code></td>
      <td>Browse/filter roles, run semantic <strong>Role Match</strong> (<code>embeddinggemma-2</code> + <code>sarvam-105b</code>), save a starting role to MongoDB, and launch realistic role-specific simulator tasks.</td>
    </tr>
    <tr>
      <td><strong>History, Drafts &amp; Privacy</strong><br/><code>/companion?tab=history</code></td>
      <td>Search/filter all Companion records (voice sessions, workbook progress, drafts, dubbing jobs), export JSON, delete individual items, or confirm <strong>Delete All Companion Data</strong>.</td>
    </tr>
    <tr>
      <td><strong>AI Profile Import &amp; Auth</strong><br/><code>/auth</code> · <code>/onboarding</code></td>
      <td>Bcrypt + <code>httpOnly</code> JWT cookies with token revocation and CSRF checks, plus a single <em>From Chat</em> onboarding flow where Sarvam 105B parses pasted ChatGPT/Claude notes into your editable profile.</td>
    </tr>
    <tr>
      <td><strong>Career Vault</strong><br/><code>/dashboard#vault</code></td>
      <td><em>Coming soon</em> — reserved on the dashboard for future document storage &amp; extraction.</td>
    </tr>
  </tbody>
</table>

---

## 🏗️ System Architecture

```mermaid
flowchart TB
  subgraph Client["Frontend — React 19 + Vite 8 + Tailwind v4 (Render Static Site)"]
    UI["Landing · Auth · Onboarding · Dashboard<br/>Workspace (Explorer · Simulator · SpeakFlow · RepoLens)<br/>AI Companion (Clock Dock · Voice Cat · Brand · Studio · History)"]
  end

  User(["Student / Builder"]) --> UI
  UI -->|"Same-origin /api/* rewrite<br/>(httpOnly SameSite=Lax cookie)"| API

  subgraph Server["Backend — Express 5 + TypeScript (Render Web Service)"]
    API["Security Layer<br/>Helmet · CORS · CSRF Origin Check · Rate Limit · Zod"]
    Auth["JWT Auth + bcrypt (12 rounds) + tokenVersion"]
    Modules["Domain Modules<br/>companion · brand · repolens · speakflow<br/>careers · profile · jobs · applications"]
    Sched["In-Process Async Job Scheduler (RepoLens)"]
  end

  API --> Auth --> Modules
  Modules --> Sched

  subgraph Data["Persistence — MongoDB Atlas (Mongoose 9)"]
    DB[("Users · Profiles · Careers · Jobs<br/>Companion Sessions, Progress, Drafts & Dubbing Jobs<br/>Brand Profiles · RepoLens Analyses & Cache")]
  end

  Modules --> DB
  Sched --> DB

  subgraph Sarvam["Sarvam AI Cloud (Backend-Only Key)"]
    S1["sarvam-105b<br/>(Reasoning, JSON, Coaching)"]
    S2["sarvam-105b-conversations<br/>(Multi-turn Dialogue & Debate)"]
    S3["saaras:v4 (STT) &<br/>bulbul:v4-flash / v3 (TTS)"]
    S4["sarvam-prism<br/>(Edge & Answer Verification)"]
    S5["embeddinggemma-2<br/>(Role Match Vectors)"]
    S6["mayura:v1 / sarvam-translate:v1<br/>(Translation)"]
    S7["Dubbing API<br/>(/dubbing/jobs)"]
  end

  Modules --> S1 & S2 & S3 & S4 & S5 & S6 & S7
  UI -.->|"Direct signed-URL PUT<br/>(zero video bytes via Node)"| S7
  Sched --> GH["GitHub REST / Tarball<br/>(read-only, never executed)"]
  Modules -.->|"Optional"| LK["LiveKit Cloud<br/>(Live Rooms)"]
```

---

## 🔄 How It Works (User & AI Flow)

```mermaid
flowchart LR
  A["1. Speak / Type / Upload<br/>(11 Indian languages or GitHub URL)"] --> B["2. CareerOS Backend<br/>(Auth, AST Analysis, Safe Delimiters)"]
  B --> C["3. Sarvam AI Pipeline<br/>(Saaras v4 · 105B · Conversations ·<br/>Prism · Embeddings · Translate · Dubbing)"]
  C --> D["4. Grounded Output<br/>(Spoken Reply · Validated Diagram ·<br/>Quoted Coaching · Brand Profile · Dubbed Clip)"]
  D --> E["5. Save, Export & Own<br/>(MongoDB · JSON · PDF · PPTX · SVG · PNG)"]
```

### Example: Voice Companion Turn
1. **User speaks** in Hindi, Telugu, Punjabi, Tamil, English, or code-mixed speech (up to 30s).
2. **`saaras:v4`** transcribes the audio with language detection *(raw audio is never saved to MongoDB)*.
3. **`sarvam-105b-conversations`** generates a thoughtful, PII-safe reply grounded in the user's career goal.
4. **`bulbul:v4-flash`** synthesizes speech using the exact target `language_code` and plays it back with the animated cat reacting in real time (`idle → listening → thinking → speaking`).

### Example: RepoLens Project Defense
1. **Static AST analysis** downloads the public repo tarball once (never executing repo code) and extracts files, routes, imports, and models.
2. **`sarvam-105b`** proposes human-friendly architecture groups, feature summaries, and slide content from the real facts.
3. **`sarvam-prism`** verifies each diagram edge verb against actual source code snippets and grades voice defense answers.
4. **Exports** generate interactive diagrams (`Layered` / `Directories`, Mermaid, SVG, PNG) and downloadable decks (`PDF` / `PPTX`).

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, TypeScript 5.8, Tailwind CSS v4, React Router 8, Zustand, React Hook Form, Zod, Lucide React |
| **Diagrams & Exports** | `@xyflow/react`, `elkjs`, `jspdf`, `pptxgenjs` |
| **AI & Speech** | **Sarvam AI** (`sarvam-105b`, `sarvam-105b-conversations`, `saaras:v4`, `bulbul:v4-flash`, `bulbul:v3`, `sarvam-prism`, `embeddinggemma-2`, `mayura:v1`, `sarvam-translate:v1`, Dubbing API) |
| **Realtime (opt.)** | `livekit-client`, `@livekit/components-react` |
| **Backend** | Node.js `>= 20`, Express 5, TypeScript 5.8, Zod, Helmet, CORS, `express-rate-limit` |
| **Database & Auth** | MongoDB Atlas, Mongoose 9, `bcrypt`, `jsonwebtoken`, `cookie-parser` |
| **Testing** | Vitest, Supertest, Testing Library, `jsdom` |
| **Deployment** | Render Blueprint (`render.yaml`) — Free Web Service + Static Site |

---

## 💻 Quick Start for Judges

### Prerequisites
- **Node.js `>= 20.0.0`** and **npm**
- A **MongoDB Atlas** URI (or local MongoDB instance)
- A **Sarvam AI API key** (from Sarvam / Indus)

### 1. Clone & install
```bash
git clone https://github.com/justsamridhi/CareerOS.git
cd CareerOS

cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure environment variables
Never commit `.env` files or real credentials.

```bash
# macOS / Linux
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

```powershell
# Windows (PowerShell)
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Add `MONGODB_URI`, `JWT_SECRET` (32+ chars), `COOKIE_SECRET` (32+ chars), and `SARVAM_API_KEY` to `backend/.env`. Leave `VITE_API_BASE_URL` empty in `frontend/.env` (Vite proxies `/api` to `http://127.0.0.1:5000`).

### 3. Run locally (two terminals)
```bash
# Terminal 1 — Backend (http://localhost:5000)
cd backend && npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend && npm run dev
```

### 4. Verify (typecheck, mocked tests & production builds)
```bash
cd backend && npm run typecheck && npm test && npm run build
cd ../frontend && npm run typecheck && npm test && npm run build
```

*(Windows shortcut: run `.\verify.ps1` at the repo root to execute everything and write `verify.log`.)*

---

## ⚙️ Environment Variables

<details>
<summary><strong>Click to expand backend &amp; frontend environment variable reference</strong></summary>

### Backend (`backend/.env` / Render Web Service)

| Variable | Required | Default / Notes |
| :--- | :---: | :--- |
| `NODE_ENV` | Prod | `development`, `test`, or `production` |
| `PORT` | No | `5000` |
| `TRUST_PROXY_HOPS` | No | `1` |
| `CLIENT_ORIGIN` | Prod | Exact `https://` frontend origin (no trailing slash) for CORS & CSRF |
| `MONGODB_URI` | Yes | MongoDB Atlas connection string |
| `JWT_SECRET` | Yes | Random secret (`>= 32` chars in prod) |
| `JWT_EXPIRES_IN` | No | `1d` |
| `COOKIE_SECRET` | Yes | Random secret (`>= 32` chars in prod) |
| `SARVAM_API_KEY` | For AI | Backend-only Sarvam AI API key |
| `SARVAM_MODEL` | No | `sarvam-105b` |
| `SARVAM_CONVERSATION_MODEL` | No | `sarvam-105b-conversations` |
| `SARVAM_EMBEDDING_MODEL` | No | `embeddinggemma-2` |
| `SARVAM_TTS_MODEL` | No | `bulbul:v4-flash` |
| `SARVAM_STT_MODEL` | No | `saaras:v4` |
| `GITHUB_TOKEN` | Opt. | Higher GitHub API rate limit for RepoLens |
| `LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | Opt. | Enables SpeakFlow Live Rooms |
| `N8N_WEBHOOK_BASE_URL` / `N8N_WEBHOOK_SECRET` | Opt. | Enables n8n webhook triggers |

### Frontend (`frontend/.env` / Render Static Site)

| Variable | Required | Default / Notes |
| :--- | :---: | :--- |
| `VITE_API_BASE_URL` | No | Leave **empty** locally (Vite proxy) and in prod (Render same-origin `/api/*` rewrite) |

</details>

---

## 📁 Project Structure

<details>
<summary><strong>Click to expand repository tree</strong></summary>

```text
CareerOS/
├── render.yaml                      # Free-tier Render Blueprint (backend + frontend)
├── verify.ps1                       # Combined local verification script -> verify.log
├── README.md
├── docs/
│   ├── RENDER_DEPLOYMENT.md         # Render setup & troubleshooting guide
│   ├── DEPLOYMENT.md                # Production readiness checklist
│   └── repolens-*.md                # RepoLens requirements, test cases & report
├── backend/
│   ├── .env.example
│   ├── src/
│   │   ├── server.ts                # DB bootstrap, HTTP server, scheduler, graceful shutdown
│   │   ├── app.ts                   # Security headers, CORS, scoped JSON parsers, route mounts
│   │   ├── config/                  # env.ts (Zod validation), db.ts
│   │   ├── middleware/              # requireAuth, csrfOriginCheck, errorHandler
│   │   ├── models/                  # User, CareerRole, JobPosting, etc.
│   │   ├── routes/                  # health, auth, profile, dashboard, careers, jobs, applications
│   │   ├── services/                # sarvamClient.ts, aiOutput.ts, jobScheduler.ts
│   │   ├── scripts/                 # verifyCompanionLanguages.ts (opt-in live 11-lang check)
│   │   └── modules/
│   │       ├── companion/           # Voice pipeline, 18-exercise curriculum, coaching engine, drafts, history, dubbing
│   │       ├── brand/               # 9 workbook activities, BrandProgressModel, BrandProfileModel
│   │       ├── repolens/            # tarball/github, AST analyze, graph, mermaid, overview, architecture, slides, jobs
│   │       └── speakflow/           # core, rehearse, debate, language registry, soft-skills, vocabulary, community
│   └── tests/                       # Vitest + Supertest suites (mocked, zero API credits)
└── frontend/
    ├── .env.example
    ├── vite.config.ts               # Vite proxy (/api -> 127.0.0.1:5000) & Vitest config
    └── src/
        ├── App.tsx                  # Lazy-loaded routes with ProtectedRoute / GuestOnlyRoute
        ├── utils/contactEmail.ts    # Shared mailto draft helper (Support, Bug Reports, Ask a Question)
        ├── services/                # Typed API clients (companionApi, brandApi, repolensApi, etc.)
        ├── pages/                   # Landing, Auth, Onboarding, Dashboard, Workspace, Companion, BrandBuilder
        └── components/
            ├── LiquidGlassBackground.tsx
            ├── DashboardShell.tsx
            ├── companion/           # CompanionFloatingDock, CompanionCat, CurriculumLabView, ContentStudioView, CompanionHistoryView
            └── workspace/           # RepoLensPanel, RepoArchitectureView, SpeakFlowShell, repolens/*
```

</details>

---

## 🔌 API Surface

All endpoints are mounted under `/api/v1` in [app.ts](file:///E:/CareerOS/backend/src/app.ts):

| Prefix | Highlights |
| :--- | :--- |
| `/api/v1/health` | Public health check (`200` when MongoDB connected, `503` degraded) |
| `/api/v1/auth` | Signup, login, logout (`tokenVersion` revocation), `/me` |
| `/api/v1/profile` · `/api/v1/dashboard` | User profile, Sarvam AI Profile Import, `selectedStartingRole`, dashboard summary |
| `/api/v1/careers` · `/api/v1/jobs` · `/api/v1/applications` | Career Explorer, semantic Role Match, opportunities, application prep |
| `/api/v1/companion` | Languages, usage, overview, sessions, voice, 18-exercise curriculum & progress, translate, drafts, history/export/delete, Sarvam Dubbing jobs |
| `/api/v1/brand` | 9 Personal Brand activities, progress, voice input, coaching feedback, editable Brand Profile |
| `/api/v1/repolens` | Estimate, analyze, job polling/cancel, analyses CRUD, features, architecture, impact, slides, pitch, defense answers, TTS |
| `/api/v1/speakflow` | Sessions, transcribe, analyze, Rehearse, Debate, vocabulary decks, soft skills, community |

---

## 🔒 Security, Privacy & Reliability

- **Auth & Sessions:** `bcrypt` (12 rounds), HS256 JWT in `httpOnly`, `SameSite=Lax` cookies (`secure: true` in prod), `tokenVersion` revocation on logout, exact-origin `csrfOriginCheck`.
- **Scoped Body Limits:** Global JSON limit stays at **`1mb`**; larger limits apply strictly before it on voice/audio routes (`4mb` RepoLens answer & pitch-feedback, `8mb` Companion/Brand voice, `12mb` SpeakFlow transcribe).
- **Zero Raw Media Stored:** Voice clips and Content Studio videos are never persisted in MongoDB. Sensitive workbook/EQ reflections support individual delete, JSON export, and confirmed **Delete All**.
- **Prompt-Injection & Secret Safety:** RepoLens never executes analysed repo code, skips secret files, masks tokens in Code Digest, and wraps untrusted code/text in delimiters before LLM calls.
- **Explicit Contact/Support Privacy:** Ask a Question, Help Center, and Report Issues open user-controlled `mailto:` drafts to `guptasamridhi242@gmail.com` — no third-party email trackers or hidden backend relay.

---

## ☁️ Deployment & Honest Status

- **Live Deployment:** Deployed on **Render's free tier** via [render.yaml](file:///E:/CareerOS/render.yaml) (`careeros-backend` Web Service + `careeros-frontend` Static Site with same-origin `/api/*` rewrite).
  - Live app: **https://careeros-frontend-ky2a.onrender.com**
  - Setup guide: [docs/RENDER_DEPLOYMENT.md](file:///E:/CareerOS/docs/RENDER_DEPLOYMENT.md)
- **What is Live:** Auth & AI Profile Import, Career Explorer & Role Match, Job Simulator, SpeakFlow (Rehearse & 1v1 Debate), RepoLens (Overview, Architecture, Code Digest, PDF/PPTX Slides, Voice Defense), AI Companion (Voice, Personal Brand, Communication Lab, Emotional Intelligence, Real-World Practice, Multilingual Content Studio, History & Drafts), and functional footer/support `mailto:` workflows.
- **Optional (requires extra keys):** LiveKit Live Rooms, `GITHUB_TOKEN` higher rate limits, n8n webhooks.
- **Planned / Not Yet Built:** Career Vault document storage, dedicated legal/credits pages (currently routed cleanly to enquiry drafts), bundled Sarvam Voice Agents SDK.

---

## 👥 Team

- **Team Name:** *\<Add your Team Name\>*
- **Builder:** Samridhi Gupta ([@justsamridhi](https://github.com/justsamridhi)) — [guptasamridhi242@gmail.com](mailto:guptasamridhi242@gmail.com)

---

<p align="center">
  Built for the <strong>Sarvam AI Year-End Hackathon 2026</strong> · Powered by <strong>Sarvam AI</strong>, <strong>MongoDB Atlas</strong> &amp; <strong>Render</strong>
</p>
