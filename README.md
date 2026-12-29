<p align="center">
  <img src="frontend/logo.png" alt="CareerOS logo" width="116" />
</p>

<h1 align="center">CareerOS</h1>

<p align="center">
  <strong>Try the real job before you commit to the career.</strong>
</p>

<p align="center">
  A full-stack career exploration, workplace simulation, English speaking &amp; debate arena, multilingual AI companion, and GitHub codebase-intelligence platform — with <strong>Sarvam AI</strong> at the heart of every workflow.
</p>

<p align="center">
  <a href="https://careeros-frontend-ky2a.onrender.com"><strong>🌐 Live App</strong></a> &nbsp;·&nbsp;
  <a href="https://github.com/justsamridhi/CareerOS"><strong>💻 GitHub</strong></a> &nbsp;·&nbsp;
  <a href="#-quick-start-for-judges"><strong>🚀 Quick Start</strong></a> &nbsp;·&nbsp;
  <a href="#-sarvam-ai-stack--deep-integration"><strong>🧠 Sarvam Stack</strong></a> &nbsp;·&nbsp;
  <a href="#-system-architecture"><strong>🏗️ Architecture</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Sarvam_AI-9_Models_%26_APIs-0B2545?style=for-the-badge" alt="Sarvam AI 9 Models and APIs" />
  <img src="https://img.shields.io/badge/Indian_Languages-11_in_Companion-2E6F9E?style=for-the-badge" alt="11 Indian Languages in Companion" />
  <img src="https://img.shields.io/badge/React_19_+_Express_5-TypeScript-0B2545?style=for-the-badge" alt="React 19 and Express 5" />
  <img src="https://img.shields.io/badge/MongoDB_Atlas-Mongoose_9-2E6F9E?style=for-the-badge" alt="MongoDB Atlas" />
</p>

---

> ### Hackathon Submission Snapshot
> | Field | Details |
> | :--- | :--- |
> | **Project** | **CareerOS** — Career Exploration, SpeakFlow Debate Arena, Multilingual AI Companion & RepoLens |
> | **Track** | *\<Add your chosen Sarvam Year-End Hackathon track\>* |
> | **Live App** | https://careeros-frontend-ky2a.onrender.com *(Render free tier wakes in ~20–30s after idle)* |
> | **Repository** | https://github.com/justsamridhi/CareerOS |
> | **Demo Video** | *\<Add your demo video link before Dec 30, 2026 12:00 AM IST\>* |
> | **Contact** | [guptasamridhi242@gmail.com](mailto:guptasamridhi242@gmail.com) |

---

## Table of Contents

1. [The Problem & Why CareerOS Exists](#-the-problem--why-careeros-exists)
2. [What Makes CareerOS Original](#-what-makes-careeros-original)
3. [Sarvam AI Stack & Deep Integration](#-sarvam-ai-stack--deep-integration)
4. [Indian Languages Supported](#-indian-languages-supported)
5. [Platform Features (End-to-End)](#-platform-features-end-to-end)
6. [System Architecture](#-system-architecture)
7. [How It Works (Key AI Pipelines)](#-how-it-works-key-ai-pipelines)
8. [Tech Stack](#-tech-stack)
9. [Quick Start for Judges](#-quick-start-for-judges)
10. [Environment Variables](#-environment-variables)
11. [Project Structure](#-project-structure)
12. [API Surface](#-api-surface)
13. [Security, Privacy & Reliability](#-security-privacy--reliability)
14. [Deployment & Honest Status](#-deployment--honest-status)
15. [Team & Support](#-team--support)

---

## 🎯 The Problem & Why CareerOS Exists

Students, fresh graduates, and early-career builders want to **choose the right career, speak with confidence, and defend the projects they build**. Most existing tools fall short in the same ways:

| Real-World Problem | How CareerOS Solves It |
| :--- | :--- |
| **Choosing careers blind** | Explore real roles, inspect skill gaps, and test role-specific tasks in **Job Simulator** using your saved target role. |
| **Weak interview & debate practice** | **SpeakFlow** provides structured English rehearsal (*Prepare for a situation*, *Speak for a minute*), a **1v1 / 2v2 Debate Arena** with **Sarvam Prism** scorecards, and an **AI Dictionary**. |
| **English-only personal growth tools** | The **AI Companion** supports voice, reflection, coaching, personal branding, and intro video localization across **11 Indian languages**. |
| **Hard-to-explain GitHub projects** | **RepoLens** turns any public repo into a code-proven architecture diagram, code digest, branded slide deck (`PDF`/`PPTX`), and voice defense interview. |
| **Generic chatbot feedback** | Every evaluation uses explicit rubrics, verbatim transcript quotes, or deterministic code-computed scoring — never invented facts or fake metrics. |

---

## ✨ What Makes CareerOS Original

- **Hybrid Deterministic + AI Engineering:**
  - In **RepoLens**, AST static analysis builds the factual ground truth; **Sarvam 105B** proposes human-readable groups and summaries; **Sarvam Prism** checks edge labels against real code snippets.
  - In **Debate Arena**, **Sarvam Prism (`POST /v2/systemone`)** evaluates typed scoring questions for *Claim*, *Evidence*, and *Rebuttal*, while **backend code calculates the exact normalized scores and total `/100`**.
- **Two Distinct, Focused Products Under One Roof:**
  - **SpeakFlow** (English-only) focuses on sharp workplace rehearsal, **1v1 & 2v2 Debate Arena**, Dictionary lookup, and session History.
  - **AI Companion** (11 Indian languages) focuses on personal growth, emotional intelligence, Personal Brand, constructive feedback, and multilingual Content Studio.
- **Character-Driven, Calm UI:** Original seated cat mascots across both **AI Companion** (cursor-aware) and **Debate Arena** (blue `FOR`, red `AGAINST`, neutral `MODERATOR`), paired with the interactive dotted `LiquidGlassBackground` and a **semi-circular clock-inspired floating navigation dock**.

---

## 🧠 Sarvam AI Stack & Deep Integration

Sarvam AI powers **9 distinct models & APIs** across CareerOS — all called strictly from the Express backend so API keys never reach the browser.

| # | Sarvam Model / API | Role in CareerOS | Where It Is Used |
| :-: | :--- | :--- | :--- |
| **1** | **`sarvam-105b`** | Core reasoning, structured JSON generation, Role Match explanations, RepoLens summaries & architecture proposals, Brand/EQ/Communication coaching, SpeakFlow briefs/reports/dictionary, Debate grounded summary, AI Profile Import | `sarvamClient.ts`, `repolens/`, `speakflow/`, `brand/`, `companion/`, `profile/` |
| **2** | **`sarvam-105b-conversations`** | Multi-turn dialogue for AI Companion Voice, SpeakFlow Rehearse (2–3 sentence replies), Debate Arena opponent turns (2–3 sentences), RepoLens interview follow-ups | `companion.service.ts`, `speakflow/`, `repolens/` |
| **3** | **`saaras:v4`** | Speech-to-Text (STT) with code-mixed & Indian-language support for Companion Voice, workbook mic input, SpeakFlow Rehearse/Debate, RepoLens voice defense | `companion.service.ts`, `brand.service.ts`, `speakflow/`, `repolens/` |
| **4** | **`bulbul:v4-flash`** | Natural Text-to-Speech (TTS) replies in Companion (exact target `language_code` per language) and SpeakFlow | `companion.config.ts`, `companion.service.ts`, `speakflow/` |
| **5** | **`bulbul:v3`** | Voice interviewer prompts inside RepoLens project defense | `repolens/` |
| **6** | **`sarvam-prism`** (`POST /v2/systemone`) | Decisions API scoring & verification — Debate Arena *Claim / Evidence / Rebuttal* checks (scores computed in code), RepoLens architecture edge verb checks, important file ranking | `speakFlowCore.sarvam.ts`, `repolens.sarvam.ts` |
| **7** | **`embeddinggemma-2`** | Semantic vector embeddings for Role Match skill/interest similarity (with deterministic fallback) | `careers/` |
| **8** | **`mayura:v1` / `sarvam-translate:v1`** | Optional side-by-side English translation in Companion exercises (never overwrites original user text) | `companion.routes.ts` |
| **9** | **Sarvam Dubbing API** (`/dubbing/jobs`) | Multilingual Content Studio — direct browser signed-URL `PUT` upload, live status polling, localized video/audio export links (`editor_flow: false`) | `dubbing.service.ts`, `ContentStudioView.tsx` |

> **Honest Technical Notes:**
> - Companion Voice uses our modular **Sarvam REST pipeline** (`saaras:v4 → sarvam-105b-conversations → bulbul:v4-flash`). Bundled **Sarvam Voice Agents** (`@sarvam/voice-agents-sdk`) is **not** currently integrated.
> - Shared error handling in `sarvamClient.ts` explicitly classifies `402` quota, `429` rate limit, `401/403` auth, `400` bad request, `TIMEOUT`, `EMPTY_OR_TRUNCATED`, `INVALID_JSON`, and `5xx` upstream errors without leaking keys or user transcripts.

---

## 🇮🇳 Indian Languages Supported (AI Companion)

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

> Switching languages mid-session in Voice Companion resets the active conversation so turns and speech always stay strictly in the selected language. Live end-to-end audio testing across all 11 languages uses the opt-in script `backend/src/scripts/verifyCompanionLanguages.ts`.

---

## 🚀 Platform Features (End-to-End)

<table>
  <thead>
    <tr>
      <th width="23%">Module</th>
      <th>What Users Can Do</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>SpeakFlow</strong> <em>(English)</em><br/><code>/workspace?tab=speakflow</code></td>
      <td>Single clean side menu (horizontal on mobile) with <strong>4 destinations</strong> — zero nested tabs, zero language boxes:<br/>
      • <strong>Rehearse:</strong> <em>Prepare for a situation</em> (<code>sarvam-105b</code> brief + whole-conversation report, 2–3 sentence replies) &amp; <em>Speak for a minute</em> (60s recording + quoted feedback).<br/>
      • <strong>Debate:</strong> <em>Debate the AI</em> (<strong>1v1 &amp; 2v2</strong>, Debate ID Card with <code>Enter arena</code>, seated blue <code>FOR</code> / red <code>AGAINST</code> / neutral <code>MODERATOR</code> cats with <code>You</code> badge &amp; motion-safe states, fixed moderator text, transcript check before sending, resume after refresh, turns saved before AI call, <strong>Retry summary</strong>, and <strong>Sarvam Prism</strong> scorecard labeled <em>AI practice feedback</em>) &amp; <em>Live Rooms</em>.<br/>
      • <strong>Dictionary:</strong> Concise English lookup (meaning, clickable synonyms/antonyms, example) powered by <code>sarvam-105b</code> and labeled <strong>AI-generated</strong>.<br/>
      • <strong>History:</strong> Single place for past sessions with honest statuses (<code>Created</code>, <code>In progress</code>, <code>Summary pending</code>, <code>Transcribed</code>, <code>Completed</code>), reopen, and delete.</td>
    </tr>
    <tr>
      <td><strong>AI Companion</strong> <em>(11 langs)</em><br/><code>/companion</code></td>
      <td>Full-screen personal-development hub with interactive dotted <code>LiquidGlassBackground</code>, seated cursor-aware cat mascot, and a <strong>semi-circular clock-inspired floating navigation dock</strong> (<code>Voice</code>, <code>Personal Brand</code>, <code>Content Studio</code>, <code>History</code>) plus contextual Personal Brand sub-nav (<code>Brand Journey</code>, <code>Communication Lab</code>, <code>Emotional Intelligence</code>, <code>Real-World Practice</code>).</td>
    </tr>
    <tr>
      <td><strong>Personal Brand &amp; Curriculum</strong><br/><code>/brand-builder</code></td>
      <td>9 guided workbook activities + editable <strong>Personal Brand Profile</strong>, plus labs for <strong>Communication</strong> (Burger Model, Bloom's Taxonomy, Active Listening, Constructive Feedback, Storytelling), <strong>Emotional Intelligence</strong> (awareness, empathy, Thomas-Kilmann conflict styles), and <strong>Real-World Practice</strong> — with voice input, coaching feedback, and opt-in translation.</td>
    </tr>
    <tr>
      <td><strong>Multilingual Content Studio</strong><br/><code>/companion?tab=studio</code></td>
      <td>Localize personal intros, project walkthroughs, interview openers, or concept explainers via the real <strong>Sarvam Dubbing API</strong>. Includes preset chips, local video/audio preview, 4-stage pipeline status, explicit consent, direct signed-URL upload, status refresh, and export downloads.</td>
    </tr>
    <tr>
      <td><strong>RepoLens</strong><br/><code>/workspace?tab=repolens</code></td>
      <td>Public GitHub repo analyser (never executes repo code). Includes Overview + Details drawer, interactive <strong>Architecture</strong> diagrams (<code>Layered</code> / <code>Directories</code> + Mermaid, SVG &amp; PNG export), <strong>Impact</strong> view, Gitingest-style <strong>Code Digest</strong> with secret masking, <strong>Slides</strong> (<code>PDF</code> via <code>jspdf</code>, <code>PPTX</code> via <code>pptxgenjs</code>), and voice defense interviews.</td>
    </tr>
    <tr>
      <td><strong>Career Explorer &amp; Job Simulator</strong><br/><code>/workspace</code></td>
      <td>Browse/filter roles, run semantic <strong>Role Match</strong> (<code>embeddinggemma-2</code> + <code>sarvam-105b</code>), save a starting role to MongoDB, and launch realistic role-specific simulator tasks.</td>
    </tr>
    <tr>
      <td><strong>Auth, AI Profile Import &amp; Support</strong><br/><code>/auth</code> · <code>/onboarding</code></td>
      <td>Bcrypt + <code>httpOnly</code> JWT cookies with token revocation and CSRF checks, <em>From Chat</em> Sarvam AI Profile Import, clean Dashboard (badges removed from all live modules), and 11 functional footer/support links + <strong>Ask a Question</strong> creating encoded <code>mailto:</code> drafts to <code>guptasamridhi242@gmail.com</code>.</td>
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
    UI["Landing · Auth · Onboarding · Dashboard<br/>Workspace (Explorer · Simulator · SpeakFlow & Debate Arena · RepoLens)<br/>AI Companion (Clock Dock · Voice Cat · Brand · Content Studio · History)"]
  end

  User(["Student / Builder"]) --> UI
  UI -->|"Same-origin /api/* rewrite<br/>(httpOnly SameSite=Lax cookie)"| API

  subgraph Server["Backend — Express 5 + TypeScript (Render Web Service)"]
    API["Security Layer<br/>Helmet · CORS · CSRF Origin Check · Rate Limit · Zod"]
    Auth["JWT Auth + bcrypt (12 rounds) + tokenVersion"]
    Modules["Domain Modules<br/>speakflow (rehearse · debate · dictionary · core)<br/>companion · brand · repolens · careers · profile · jobs"]
    Sched["In-Process Async Job Scheduler (RepoLens)"]
  end

  API --> Auth --> Modules
  Modules --> Sched

  subgraph Data["Persistence — MongoDB Atlas (Mongoose 9)"]
    DB[("Users · Profiles · Careers · Jobs<br/>Speak & Rehearse Sessions · Live Rooms, Safety & Friend Requests<br/>Companion Sessions, Progress, Drafts & Dubbing Jobs<br/>Brand Profiles · RepoLens Analyses & Cache")]
  end

  Modules --> DB
  Sched --> DB

  subgraph Sarvam["Sarvam AI Cloud (Backend-Only Key)"]
    S1["sarvam-105b<br/>(Briefs, Reports, Dictionary, Coaching, JSON)"]
    S2["sarvam-105b-conversations<br/>(Debate Turns, Rehearse Replies, Companion Voice)"]
    S3["saaras:v4 (STT) &<br/>bulbul:v4-flash / v3 (TTS)"]
    S4["sarvam-prism (/v2/systemone)<br/>(Debate Checks & RepoLens Verification)"]
    S5["embeddinggemma-2<br/>(Role Match Vectors)"]
    S6["mayura:v1 / sarvam-translate:v1<br/>(Side-by-Side Translation)"]
    S7["Dubbing API<br/>(/dubbing/jobs)"]
  end

  Modules --> S1 & S2 & S3 & S4 & S5 & S6 & S7
  UI -.->|"Direct signed-URL PUT<br/>(zero video bytes via Node)"| S7
  Sched --> GH["GitHub REST / Tarball<br/>(read-only, never executed)"]
  Modules -.->|"Optional"| LK["LiveKit Cloud<br/>(Live Debate Audio)"]
```

---

## 🔄 How It Works (Key AI Pipelines)

```mermaid
flowchart LR
  A["1. Speak / Type / Upload<br/>(Audio · Text · Video · GitHub URL)"] --> B["2. CareerOS Backend<br/>(Save Turn · AST Facts · Untrusted-Data Wrap)"]
  B --> C["3. Sarvam AI Pipeline<br/>(Saaras v4 · 105B · Conversations ·<br/>Prism · Embeddings · Translate · Dubbing)"]
  C --> D["4. Code Verification<br/>(Verbatim Quote Checks · Deterministic Scoring)"]
  D --> E["5. Save, Resume & Export<br/>(MongoDB · JSON · PDF · PPTX · SVG · PNG)"]
```

- **Debate Arena Turn & Scorecard Flow:**
  1. User picks `1v1` or `2v2`, topic, and `For` / `Against` → sees the **Debate ID Card** → clicks **`Enter arena`**.
  2. Each user turn is saved to MongoDB **before** calling `sarvam-105b-conversations` (`2–3` crisp sentences replying to the latest point).
  3. On completion, `sarvam-105b` writes the grounded summary (*What went well*, *Weakest claim* + missing reason/example/rebuttal + stronger version + evidence to find, *Practise next*), while **`sarvam-prism` (`POST /v2/systemone`)** runs *Claim / Evidence / Rebuttal* checks and **backend code computes the final scores `/100`**.
  4. If the summary fails, all turns remain safely saved under `Summary pending` with a **`Retry summary`** button.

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
Never commit `.env` files or secrets.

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
| `LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | Opt. | Enables SpeakFlow Live Rooms audio |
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
│   │       ├── speakflow/           # core (1v1/2v2 debate, prism scorecard), rehearse (+dictionary), debate (live rooms, safety, friends), language
│   │       ├── companion/           # Voice pipeline, 18-exercise curriculum, coaching engine, drafts, history, dubbing
│   │       ├── brand/               # 9 workbook activities, BrandProgressModel, BrandProfileModel
│   │       └── repolens/            # tarball/github, AST analyze, graph, mermaid, overview, architecture, slides, jobs
│   └── tests/                       # Vitest + Supertest suites (mocked, zero API credits)
└── frontend/
    ├── .env.example
    ├── vite.config.ts               # Vite proxy (/api -> 127.0.0.1:5000) & Vitest config
    └── src/
        ├── App.tsx                  # Lazy-loaded routes with ProtectedRoute / GuestOnlyRoute
        ├── utils/contactEmail.ts    # Shared mailto draft helper (Support, Bug Reports, Ask a Question)
        ├── services/                # Typed API clients (speakFlowCoreApi, rehearseApi, debateArenaApi, companionApi, brandApi, repolensApi)
        ├── pages/                   # Landing, Auth, Onboarding, Dashboard, Workspace, Companion, BrandBuilder
        └── components/
            ├── LiquidGlassBackground.tsx
            ├── DashboardShell.tsx
            ├── companion/           # CompanionFloatingDock, CompanionCat, CurriculumLabView, ContentStudioView, CompanionHistoryView
            └── workspace/           # SpeakFlowShell, AiDebatePanel, DebateCatAvatar, DictionaryPanel, RehearsePanel, DebateArenaPanel, RepoLensPanel, RepoArchitectureView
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
| `/api/v1/speakflow` | Practice sessions, transcribe, analyze, `POST /debates/:id/turns`, `POST /debates/:id/complete` (grounded report + Prism scorecard), TTS |
| `/api/v1/speakflow/rehearse` | `POST /brief`, sessions & turns, whole-conversation `POST /sessions/:id/report`, `POST /dictionary` |
| `/api/v1/speakflow/debate` | Public lobby, private rooms by invite code, alias joins, pre/post votes & swing, mute/report/block, mutual-consent friend requests |
| `/api/v1/companion` | Languages, usage, overview, sessions, voice, 18-exercise curriculum & progress, translate, drafts, history/export/delete, Sarvam Dubbing jobs |
| `/api/v1/brand` | 9 Personal Brand activities, progress, voice input, coaching feedback, editable Brand Profile |
| `/api/v1/repolens` | Estimate, analyze, job polling/cancel, analyses CRUD, features, architecture, impact, slides, pitch, defense answers, TTS |

---

## 🔒 Security, Privacy & Reliability

- **Auth & Sessions:** `bcrypt` (12 rounds), HS256 JWT in `httpOnly`, `SameSite=Lax` cookies (`secure: true` in prod), `tokenVersion` revocation on logout, exact-origin `csrfOriginCheck`.
- **Scoped Body Limits:** Global JSON limit stays at **`1mb`**; larger limits apply strictly before it on voice/audio routes (`4mb` RepoLens, `8mb` Companion/Brand, `12mb` SpeakFlow transcribe).
- **Privacy by Design:** Zero raw audio or uploaded video bytes stored in MongoDB. Live Rooms use **aliases** (real identity revealed only on mutual friend-request acceptance) and never list private/AI-practice rooms publicly.
- **Prompt-Injection & Secret Safety:** RepoLens never executes analysed repo code, skips secret files, masks tokens in Code Digest, and wraps untrusted code/text in `<untrusted_data>` delimiters before LLM calls.
- **Honest Contact/Support:** Footer links & Ask a Question open user-controlled `mailto:` drafts to `guptasamridhi242@gmail.com` — never falsely claiming automatic delivery.

---

## ☁️ Deployment & Honest Status

- **Live Deployment:** Deployed on **Render's free tier** via [render.yaml](file:///E:/CareerOS/render.yaml) (`careeros-backend` Web Service + `careeros-frontend` Static Site with same-origin `/api/*` rewrite).
  - Live app: **https://careeros-frontend-ky2a.onrender.com**
  - Setup guide: [docs/RENDER_DEPLOYMENT.md](file:///E:/CareerOS/docs/RENDER_DEPLOYMENT.md)
- **What Is Live:** Auth & AI Profile Import, Career Explorer & Role Match, Job Simulator, SpeakFlow (`Rehearse`, `Debate` with 1v1/2v2 ID Card, seated cats & Sarvam Prism scorecard, `Dictionary`, `History`), Live Rooms backend (public/private invite codes, aliases, vote swing, safety, mutual friend requests), RepoLens (Overview, Architecture, Code Digest, PDF/PPTX Slides, Voice Defense), AI Companion (Voice across 11 languages, clock dock, Personal Brand, Communication Lab, Emotional Intelligence, Real-World Practice, Multilingual Content Studio, History & Drafts), and functional footer/support `mailto:` workflows.
- **Remaining / Optional:**
  - Live Rooms UI controls inside `DebateArenaPanel.tsx` for invite-code entry, mute/report/block buttons, vote swing display, and friend-request inbox (backend & API client are ready).
  - Optional external keys: LiveKit Live Rooms audio, `GITHUB_TOKEN` higher rate limits, n8n webhooks.
  - Planned: Career Vault document storage, dedicated legal/credits pages (currently routed cleanly to enquiry drafts), bundled Sarvam Voice Agents SDK.

---

## 👥 Team & Support

- **Team Name:** *\<Add your Team Name\>*
- **Builder:** Samridhi Gupta ([@justsamridhi](https://github.com/justsamridhi)) — [guptasamridhi242@gmail.com](mailto:guptasamridhi242@gmail.com)

---

<p align="center">
  Built for the <strong>Sarvam AI Year-End Hackathon 2026</strong> · Powered by <strong>Sarvam AI</strong>, <strong>MongoDB Atlas</strong> &amp; <strong>Render</strong>
</p>
