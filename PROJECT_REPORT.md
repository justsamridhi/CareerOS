# CareerOS — Project Report

> **Verification note:** In this environment, `run_command` fails immediately with `exec: "e:\\CareerOS\\powershell": executable file not found in %PATH%`. Therefore, **all details below are verified by reading source files**, NOT by executing commands, dev servers, tests, builds, git commands, or live external API calls in this session. Where unknown, `"Unknown"` is written explicitly.

---

## 1. Product & Audience
- **Name:** CareerOS
- **Tagline:** *"Try the real job before you commit to the career."*
- **Purpose:** Full-stack career exploration, realistic job-task simulation, communication coaching, multilingual language exchange, vocabulary retention, and structured debate platform.
- **Target users:** Students, early-career professionals, and career changers exploring technology and non-technology roles (e.g., healthcare, education, finance, hospitality, skilled trades) and improving speaking/communication skills.
- **Sources:** `docs/architecture/sarvam-ai-and-speakflow.md`, `frontend/src/pages/WorkspacePage.tsx`, `frontend/src/data/roles.ts`, `backend/src/models/User.ts`.

---

## 2. Tech Stack & Folder Structure
- **Frontend (`frontend/`):** React `^19.3.1`, Vite `^8.4.6`, TypeScript `^5.8.2`, Tailwind CSS `^4.3.5` (`@tailwindcss/vite`), React Router `^8.5.5`, Zustand `^5.1.1`, React Hook Form `^7.94.0`, Zod `^4.6.7`, `lucide-react` `^1.96.0`, Vitest `^5.1.2`, `@testing-library/react` `^16.3.3`, `jsdom` `^31.3.0`. (`livekit-client` is imported by `LiveKitAudioRoom.tsx` and **must be installed locally** via `npm install livekit-client`.)
- **Backend (`backend/`):** Node `>=20.0.0`, Express `^5.3.0`, TypeScript `^5.8.2`, Mongoose `^9.13.6`, Zod `^4.6.7`, `bcrypt` `^6.0.0`, `jsonwebtoken` `^9.0.3`, `cookie-parser` `^1.4.7`, `cors` `^2.8.5`, `helmet` `^9.0.0`, `express-rate-limit` `^8.7.6`, `dotenv` `^16.4.7`, Vitest `^5.1.2`, Supertest `^7.3.2`, `tsx` `^4.23.16`.
- **Database:** MongoDB Atlas via Mongoose (`backend/src/config/db.ts`).
- **Key structure:**
  - `frontend/src/App.tsx` — lazy-loaded routes (`/`, `/auth`, `/onboarding`, `/dashboard`, `/workspace`).
  - `frontend/src/pages/WorkspacePage.tsx` — 4 workspace tabs (`explorer`, `simulator`, `speakflow`, `repolens`); legacy `?tab=debate` opens SpeakFlow → Debate.
  - `frontend/src/components/workspace/` — `CareerExplorerPanel.tsx`, `SoftSkillsPanel.tsx`, `LanguagePreferencesPanel.tsx`, `SpeakFlowCorePanel.tsx`, `LanguageExchangePanel.tsx`, `LiveKitAudioRoom.tsx`, `VocabularyPanel.tsx`, `DebateArenaPanel.tsx`.
  - `frontend/src/services/` — `authApi.ts`, `profileApi.ts`, `careersApi.ts`, `dashboardApi.ts`, `softSkillsApi.ts`, `languageApi.ts`, `speakFlowCoreApi.ts`, `communityApi.ts`, `vocabularyApi.ts`, `debateArenaApi.ts`.
  - `backend/src/app.ts` — Express app, security middleware, and router mounting.
  - `backend/src/config/env.ts` — Zod-validated environment config.
  - `backend/src/middleware/auth.ts` — `requireAuth` (JWT httpOnly cookie + `tokenVersion`) and `csrfOriginCheck`.
  - `backend/src/services/sarvamClient.ts` — Centralized Sarvam HTTP client (`api-subscription-key`, timeout, retry).
  - `backend/src/modules/speakflow/` — `soft-skills/`, `language/`, `core/`, `community/`, `vocabulary/`, `debate/`.
  - `docs/architecture/sarvam-ai-and-speakflow.md`, `docs/n8n/speakflow-community-workflows.md`.

---

## 3. Running Locally & Environment Variables
- **Commands:**
  - Backend: `Set-Location E:\CareerOS\backend` → `npm install` → `npm run dev` (default port `5000`).
  - Frontend: `Set-Location E:\CareerOS\frontend` → `npm install` → `npm install livekit-client` → `npm run dev` (Vite dev server at `http://localhost:5173`).
- **Backend env variable names (`backend/src/config/env.ts`, `backend/.env.example` — values never listed):**
  - Core: `NODE_ENV`, `PORT`, `CLIENT_ORIGIN`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `COOKIE_SECRET`.
  - Sarvam AI: `SARVAM_API_KEY`, `SARVAM_MODEL`, `SARVAM_CONVERSATION_MODEL`, `SARVAM_EMBEDDING_MODEL`, `SARVAM_TTS_MODEL`, `SARVAM_STT_MODEL`.
  - LiveKit: `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`.
  - n8n (optional): `N8N_WEBHOOK_BASE_URL`, `N8N_WEBHOOK_SECRET`.
- **Frontend env variable names:** `VITE_API_BASE_URL` (optional; defaults to relative `/api/...` proxy).

---

## 4. Pages & Tabs Status

| Route / Tab | User Capability | Status (code-read) |
|---|---|---|
| `/` (`LandingPage`) | Marketing hero, interactive dotted/glass background, CTA | Working |
| `/auth` (`AuthPage`) | Sign up / Sign in (GuestOnlyRoute) | Working |
| `/onboarding` (`OnboardingPage`) | Profile setup & AI-assisted JSON import (ProtectedRoute) | Working |
| `/dashboard` (`DashboardPage`) | Learner overview, workspace cards (ProtectedRoute) | Working |
| `/workspace?tab=explorer` | Career catalogue, Role Match v2, Career Detail, Live Jobs, Easy Apply | Working |
| `/workspace?tab=simulator` | Loads saved `selectedStartingRole` from server; draft submission | Partial (draft-only; no automated grading) |
| `/workspace?tab=repolens` | Validates GitHub repo URL format | UI only (analysis not implemented) |
| SpeakFlow → `Soft Skills Simulator` | 6 scenarios, role-play chat, speech analysis, reports | Working |
| SpeakFlow → `Languages` | 11-language registry, prefs, translate, transliterate, STT | Working |
| SpeakFlow → `Speaking prompt` (`SpeakFlowCorePanel`) | ≤60s recording, ≤26s WAV chunking, Saaras STT, deterministic metrics, quote-verified feedback, retry compare | Working |
| SpeakFlow → `Debate practice` (`?tab=debate`) | 3-turn opposite-side AI debate, Bulbul TTS, debate report | Working |
| SpeakFlow → `Debate Arena` | 2v2 Live & AI Practice debates, server state machine, private prep, anonymous HMAC voting, 100-pt rubric report, Quick 3-Turn shortcut | Partial (LiveKit WebRTC needs `livekit-client` installed) |
| SpeakFlow → `Community` | Partner profile, reciprocal matching, connections, text chat, voice notes (7-day TTL), Saaras STT, Voice Rooms, invites, block/report | Partial (LiveKit WebRTC needs `livekit-client` installed; n8n needs deployment) |
| SpeakFlow → `Vocabulary` | Overview, decks CRUD, CSV import, Sarvam-105B generator, active recall study, FSRS-4.5 scheduler, community publish/save/fork, progress | Working |

---

## 5. User Journey & Where It Breaks
1. Landing (`/`) → Auth (`/auth`) → Onboarding (`/onboarding`) → Dashboard (`/dashboard`) → Workspace (`/workspace`).
2. **Known break / prerequisite points:**
   - Live audio in **Community Voice Rooms** and **Live 2v2 Debate Arena** requires `npm install livekit-client` in `frontend/` and valid `LIVEKIT_*` vars in `backend/.env`.
   - `/workspace` is not wrapped in `ProtectedRoute` in `App.tsx`, though its backend APIs enforce `requireAuth`.
   - Job Simulator saves drafts in client session only (no backend submission grading).
   - RepoLens only validates URL syntax.
   - n8n reminders/notifications are skipped unless `N8N_WEBHOOK_BASE_URL` and `N8N_WEBHOOK_SECRET` are configured and deployed.

---

## 6. API Routes (Backend Express 5)
Mounted in `backend/src/app.ts` (most routes require JWT httpOnly cookie + `csrfOriginCheck`):

- **Health:** `GET /api/v1/health` (public) → `{ status, service, timestamp, database }`.
- **Auth, Profile, Dashboard, Careers, Jobs, Applications:** Mounted at `/api/v1/auth`, `/api/v1/profile`, `/api/v1/dashboard`, `/api/v1/careers`, `/api/v1/jobs`, `/api/v1/applications` (exact sub-route lists not re-read in this pass: **Unknown**).
- **SpeakFlow Language (`/api/v1/speakflow`):**
  - `GET /languages` (public) — 11-language registry.
  - `GET|PUT /language/preferences` (auth) — user language settings.
  - `POST /language/translate`, `POST /language/transliterate`, `POST /language/text-to-speech`, `POST /language/speech-to-text*` (auth, rate-limited).
- **SpeakFlow Core (`/api/v1/speakflow`, auth scoped strictly to `/sessions`, `/debates`, `/tts`):**
  - `POST|GET /sessions`, `GET|DELETE /sessions/:id`, `POST /sessions/:id/transcribe`, `POST /sessions/:id/analyze`, `POST /sessions/:id/retry`.
  - `POST /debates/:id/turns`, `POST /debates/:id/complete`, `POST /tts`.
- **SpeakFlow Soft Skills (`/api/v1/speakflow/soft-skills`):**
  - `GET /scenarios`, `GET /scenarios/:id` (public); session, message, audio, report, and progress routes (auth — exact sub-route lines beyond line 120 not re-read in this pass: **Unknown**).
- **SpeakFlow Community (`/api/v1/speakflow/community`, all auth):**
  - `GET|PUT /profile`, `GET /matches`, `GET /matches/:profileId`, `POST /match/refresh`.
  - `POST|GET /connections`, `PATCH|DELETE /connections/:id`.
  - `GET /conversations`, `GET|POST /conversations/:id/messages`, `DELETE /conversations/:id/messages/:messageId`, `POST /conversations/:id/voice-notes`, `GET /voice-notes/:noteRef`, `POST /voice-notes/:noteRef/transcribe`.
  - `GET|POST /rooms`, `GET /rooms/:id`, `POST /rooms/:id/join|leave|close`, `POST /rooms/:id/invitations`, `DELETE /rooms/:id/invitations/:invitationId`, `POST /rooms/join-by-code`, `POST /rooms/:id/participants/remove|mute`.
  - `POST /report`, `POST /block`, `DELETE /block/:profileId`.
- **SpeakFlow Vocabulary (`/api/v1/speakflow/vocabulary`, all auth):**
  - `GET|POST /decks`, `GET|PATCH|DELETE /decks/:id`, `POST /decks/:id/cards`, `POST /decks/:id/import-csv`, `PATCH|DELETE /cards/:id`.
  - `POST /generate`, `POST /sentence-feedback`, `POST /cards/:id/pronounce`.
  - `GET /study/due`, `POST /reviews`, `GET /community`, `POST /decks/:id/publish|save|fork|report`, `GET /progress`, `GET /review-history`.
- **SpeakFlow Debate Arena (`/api/v1/speakflow/debate`):**
  - `GET /topics` (public).
  - Auth: `GET|POST /sessions`, `GET /sessions/:id`, `POST /sessions/:id/join`, `PUT /sessions/:id/preparation`, `POST /sessions/:id/preparation/coach`, `POST /sessions/:id/advance`, `POST /sessions/:id/turns`, `POST /sessions/:id/ai-turn`, `POST /sessions/:id/votes`, `GET /sessions/:id/votes/results`, `POST /sessions/:id/evaluate`.

---

## 7. Database Models (MongoDB / Mongoose)
- **Core:** `User` (`fullName`, `email`, `passwordHash`, `role`, `profileCompleted`, `tokenVersion`, `profile`). Other pre-existing models (`CareerRole`, `JobPosting`, `SavedApplication`, etc.) not re-read in this pass: **Unknown** details.
- **Multilingual:** `language_preferences` (unique `userId`).
- **Soft Skills:** `SimulationSession`, `SimulationMessage`, `SoftSkillScenario`, `SoftSkillReport`, `SoftSkillProgress`, `SpeechAnalysis`.
- **SpeakFlow Core:** `speak_sessions` (`userId`, `activityType`, `purpose`, `topic`, `language`, `transcript`, `transcriptWords`, `measures`, `feedback`, `attemptGroupId`, `previousAttemptId`, `debateMessages`, `debateReport`).
- **Community:** `language_exchange_profiles` (unique `userId`), `partner_connections` (unique `pairKey`), `community_conversations` (unique `connectionId`), `community_messages`, `community_voice_notes` (7-day TTL index, ≤2 MB), `community_rooms` (opaque `livekitRoomName`), `room_invitations` (hashed code + TTL), `community_blocks`, `community_reports`.
- **Vocabulary:** `vocabulary_decks`, `vocabulary_cards` (unique `{ deckId, normalizedWord }`), `user_vocabulary_states` (unique `{ userId, cardId }`, FSRS-4.5 fields), `vocabulary_review_logs` (append-only), `vocabulary_deck_memberships` (unique `{ userId, deckId }`), `vocabulary_deck_reports`.
- **Debate Arena:** `debate_sessions`, `debate_participants` (unique partial `{ sessionId, seatSlot }` & `{ sessionId, userId }`), `debate_turns`, `debate_preparations` (unique `{ sessionId, userId }`), `debate_votes` (unique `{ sessionId, pollType, voterKeyHash }`), `debate_reports`.

---

## 8. AI & External Integrations

| Service / Model | Endpoint | Purpose | Live Call Verified Here? |
|---|---|---|---|
| `sarvam-105b` | `POST /v2/chat/completions` | Core feedback, vocab generation, sentence check, debate prep coach & evaluator | Unknown (shell blocked) |
| `sarvam-105b-conversations` | `POST /v2/chat/completions` | Soft Skills role-play, Core 3-turn debate, Debate Arena AI debaters | Unknown (shell blocked) |
| `saaras:v4` | `POST /speech-to-text` | ≤26s WAV chunk STT, multilingual STT, community voice-note STT | Unknown (shell blocked) |
| `mayura:v1` / `sarvam-translate:v1` | `POST /translate` | Conversational/code-mixed & formal translation | Unknown (shell blocked) |
| Transliteration API | `POST /transliterate` | Native ↔ Roman script conversion | Unknown (shell blocked) |
| `bulbul:v4-flash` | `POST /text-to-speech` | Optional TTS for Soft Skills, Debate, Vocabulary pronunciation | Unknown (shell blocked) |
| LiveKit WebRTC | `LIVEKIT_URL` | Server HS256 JWT tokens + frontend `livekit-client` audio bridge | Not live-verified (`livekit-client` install pending) |
| n8n Webhooks | `N8N_WEBHOOK_BASE_URL` | Signed HMAC-SHA256 async notifications/reminders | Not live-verified / deployment Unknown |

---

## 9. Design System
Defined in `frontend/src/index.css`:
- **Palette:** Ivory `#FAF6F0`, Ivory soft `#F3EDE2`, Ivory deep `#E8DFD0`, Navy `#0B2545`, Navy deep `#071930`, Ocean `#2E6F9E`, Ocean muted `#4A85AE`, Sky `#8BBAD9`, Sky soft `#DCEBF5`, Charcoal `#1E242B`, Muted `#5A6470`.
- **Typography:** `Plus Jakarta Sans` (sans), `Instrument Serif` (display serif).
- **Layout:** Top horizontal navigation (no sidebar), pill sub-tabs inside `SpeakFlow`, `.glass-panel` translucent cards, subtle ambient gradients (`LiquidGlassBackground.tsx`), focus-visible ocean outline.

---

## 10. Architecture Diagram

```mermaid
flowchart LR
  User["Browser (React 19 + Vite)"] --> API["Express 5 REST API (/api/v1)"]
  User -. "WebRTC Audio (livekit-client)" .-> LK["LiveKit Cloud"]
  API --> DB["MongoDB Atlas (Mongoose)"]
  API --> Sarvam["Sarvam AI (105B / Saaras / Mayura / Bulbul)"]
  API --> LKToken["LiveKit HS256 JWT Signer"]
  API -. "HMAC-SHA256 Webhooks" .-> N8N["n8n Workflows (optional)"]
```

---

## 11. Hardcoded / Placeholder Content
- `frontend/src/data/roles.ts`: Static `CAREER_ROLES` sample tasks used by Job Simulator.
- `backend/src/modules/speakflow/debate/debate.formats.ts`: Curated `DEBATE_TOPICS` catalogue and `DEFAULT_2V2_TIMINGS`.
- `backend/src/modules/speakflow/language/language.registry.ts`: 11 supported language definitions and verified TTS voice IDs (`en-IN`, `hi-IN`).
- `backend/src/modules/speakflow/soft-skills/scenarios/scenario.data.ts`: 6 default soft-skills scenarios.
- `frontend/src/components/workspace/LanguageExchangePanel.tsx` & `VocabularyPanel.tsx`: Fallback `en-IN` / `hi-IN` language list if `/api/v1/speakflow/languages` fails.
- RepoLens & Job Simulator feedback: Honest placeholder notices (no fake results).

---

## 12. Tests, Typecheck & Build Results
- **Executed in this session:** **NONE** — `run_command` failed with `exec: "e:\\CareerOS\\powershell": executable file not found in %PATH%`.
- **Test suites present (read from disk):**
  - Backend: `tests/softSkills.test.ts`, `tests/speakFlowCore.test.ts`, `tests/community.test.ts`, `tests/vocabulary.test.ts`, `tests/debateArena.test.ts` (plus pre-existing auth/career/roleMatch tests).
  - Frontend: `src/App.test.tsx`, `src/components/workspace/SpeakFlowCorePanel.test.tsx`, `src/components/workspace/LanguageExchangePanel.test.tsx`, `src/components/workspace/VocabularyPanel.test.tsx`, `src/components/workspace/DebateArenaPanel.test.tsx`.

---

## 13. Security Problems, Bugs & Unfinished Work (Ordered)
1. **Uninstalled dependency (`P1`):** `livekit-client` must be installed in `frontend/` for `LiveKitAudioRoom.tsx` to compile and stream WebRTC audio.
2. **Unverified live integrations (`P1`):** Sarvam live calls, LiveKit multi-user audio, and n8n webhooks have not been live-tested in this session.
3. **Hardcoded fallback secret in `livekit.service.ts` / `debate.routes.ts` (`P2`):** `generateOpaqueParticipantIdentity` and `deriveAnonymousVoterKey` fall back to constant strings if env secrets are unset (safe only in dev/test; production always sets `JWT_SECRET`/`LIVEKIT_API_SECRET`).
4. **Incomplete product modules (`P2`):** Job Simulator grading, RepoLens walkthroughs, and n8n deployed workflow JSON exports are not yet implemented.
5. **FSRS library swap (`P3`):** `fsrs.service.ts` implements the published FSRS-4.5 spec directly (including the `initDifficulty(4)` mean-reversion fix); can delegate to `ts-fsrs` once installed locally.
6. **Non-`en-IN`/`hi-IN` TTS voices (`P3`):** Only English (`simran_en_customer`) and Hindi (`kavya_hi_conversational`) have verified persona IDs configured in `language.registry.ts`.

---

## 14. Deployment Status
- **Status:** Unknown (no live deployment verified).
- **Planned / referenced:** Vercel (frontend), Render (backend), MongoDB Atlas (database).
- **Still needed:** Install `livekit-client` in `frontend/`, set all required backend env vars (including `LIVEKIT_*` and optional `N8N_*`), verify `trust proxy` configuration behind reverse proxies, and run end-to-end live verification across Sarvam, LiveKit, and n8n.

---

## 15. Git State
- **Branch:** Unknown (`run_command` blocked by PowerShell `PATH` error).
- **Last five commits:** Unknown.
- **Uncommitted changes:** Unknown (this session created/edited SpeakFlow Core, Community, Vocabulary, Debate Arena, LiveKitAudioRoom, test fixes, and `PROJECT_REPORT.md` — verify locally with `git status`).

