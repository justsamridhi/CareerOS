# CareerOS Production Deployment Guide

This guide covers deploying **CareerOS** (`main`) cleanly with **Vercel** (frontend + same-origin `/api/*` rewrite), **Render** (always-on Node 20+ backend), and **MongoDB Atlas**.

> **Security reminder:** Never commit `.env` files, API keys, database connection strings, or secrets.

---

## 1. Recommended Architecture

| Layer | Service | Reason |
|-------|---------|--------|
| **Frontend (SPA + `/api` proxy)** | **Vercel** | Native Vite build, automatic HTTPS, same-origin `/api/*` rewrite so `httpOnly; Secure; SameSite=Lax` cookies work in every browser (including Safari). |
| **Backend (Express 5 + async jobs)** | **Render Web Service** (Starter always-on) | Keeps long-running RepoLens `sarvam-105b` jobs and `jobScheduler` alive without serverless timeouts. |
| **Database** | **MongoDB Atlas** | Managed replica set for users, profiles, careers, SpeakFlow, and RepoLens data. |
| **AI & Realtime** | **Sarvam AI** + **LiveKit Cloud** | Secrets remain strictly backend-only. |

---

## 2. Deployment Sequence

### Step 1 — MongoDB Atlas Setup & Index Migration
1. Create or verify your MongoDB Atlas cluster and database user.
2. Add Render's outbound IPs (or `0.0.0.0/0` temporarily if restricted to strong credentials) in **Network Access**.
3. **Important index migration (existing databases only):**
   The `repolens_analyses` collection unique index changed to include `analyzerVersion`.
   - **Old index name (drop ONLY this index — never delete documents):**
     `userId_1_owner_1_repo_1_commitSha_1_language_1`
   - **New index definition (created automatically by Mongoose on startup):**
     `{ userId: 1, owner: 1, repo: 1, commitSha: 1, language: 1, analyzerVersion: 1 }` (`unique: true`)
     Index name: `userId_1_owner_1_repo_1_commitSha_1_language_1_analyzerVersion_1`
   - Check in `mongosh`:
     ```js
     db.repolens_analyses.getIndexes()
     // Only if the old index exists:
     db.repolens_analyses.dropIndex("userId_1_owner_1_repo_1_commitSha_1_language_1")
     ```

### Step 2 — Deploy Backend on Render
- **Root Directory:** `backend`
- **Build Command:** `npm ci && npm run build`
- **Start Command:** `npm start` (`node dist/server.js`)
- **Health Check Path:** `/api/v1/health` (returns HTTP `200` when MongoDB is connected, `503` when degraded)
- **Required Environment Variables (Render Dashboard):**
  - `NODE_ENV=production`
  - `PORT` (Render sets automatically)
  - `TRUST_PROXY_HOPS=2` *(use `2` for Vercel rewrite → Render; use `1` only if frontend calls Render directly)*
  - `CLIENT_ORIGIN=https://<your-vercel-domain>` *(exact HTTPS origin, no trailing slash)*
  - `MONGODB_URI=<atlas-connection-string>` *(required in production)*
  - `JWT_SECRET=<random-secret-32+-chars>` *(required in production)*
  - `JWT_EXPIRES_IN=1d`
  - `COOKIE_SECRET=<random-secret-32+-chars>` *(required in production)*
  - `SARVAM_API_KEY=<key>`
  - `SARVAM_MODEL=sarvam-105b`
  - `SARVAM_CONVERSATION_MODEL=sarvam-105b-conversations`
  - `SARVAM_EMBEDDING_MODEL=embeddinggemma-2`
  - `SARVAM_TTS_MODEL=bulbul:v4-flash`
  - `SARVAM_STT_MODEL=saaras:v4`
- **Optional Environment Variables:**
  - `GITHUB_TOKEN=<pat>` *(recommended to avoid GitHub API 60 req/hr limit on RepoLens)*
  - `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` *(SpeakFlow Live Rooms)*
  - `N8N_WEBHOOK_BASE_URL`, `N8N_WEBHOOK_SECRET`

> On startup, `backend/src/server.ts` automatically sweeps orphaned `RepoJobModel` rows left in `"queued"` / `"running"` from a previous crash/restart and marks them `"failed"` so users can retry cleanly.

### Step 3 — Update `frontend/vercel.json` & Deploy Frontend on Vercel
1. Replace the placeholder in `frontend/vercel.json` with your real Render URL:
   ```json
   {
     "rewrites": [
       {
         "source": "/api/:path*",
         "destination": "https://<YOUR-ACTUAL-RENDER-SERVICE>.onrender.com/api/:path*"
       },
       {
         "source": "/(.*)",
         "destination": "/index.html"
       }
     ]
   }
   ```
2. **Vercel Project Settings:**
   - **Root Directory:** `frontend`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Environment Variables:** Leave `VITE_API_BASE_URL` **empty** so `/api/*` stays same-origin through the rewrite.

### Step 4 — Verify `TRUST_PROXY_HOPS` Chain
After both Vercel and Render are live:
1. Open your deployed Vercel site and send an authenticated request (or hit `/api/v1/health` through Vercel).
2. Confirm in Render logs / rate-limit headers that rate limiting distinguishes real client IPs instead of bucketing every user under a single proxy IP.
   - Behind **Vercel rewrite → Render**, `X-Forwarded-For` typically has 2 hops (`TRUST_PROXY_HOPS=2`).
   - If you ever hit Render directly without the rewrite, set `TRUST_PROXY_HOPS=1`.

---

## 3. Post-Deployment Smoke Tests
1. **Health:** `GET https://<your-vercel-domain>/api/v1/health` → HTTP `200`, `"database": "connected"`.
2. **Auth & cookies:** Sign up / sign in, refresh a protected page (`/workspace`), verify session persists, then sign out and confirm `401`.
3. **Career Explorer:** Load catalogue and Role Match.
4. **RepoLens:** Analyse a small public GitHub repo → check **Overview**, **Architecture** (`Layered`, `Directories`, `Files`), **Digest**, **Slides** (5-page PDF), and **Interview**.
5. **Voice upload size:** Submit a short voice pitch/answer (>1 MB JSON payload allowed on `/api/v1/repolens` and `/api/v1/speakflow`; other routes remain capped at `1mb`).

---

## 4. Rollback Instructions
- **Frontend (Vercel):** Open **Deployments** → select previous healthy deployment → **Promote to Production**.
- **Backend (Render):** Open **Events / Deploys** → select previous healthy build → **Rollback to this deploy**.
- **Database:** Keep `repolens_analyses` documents intact; never drop the collection during rollback.

---

## 5. Common Errors & Fixes
| Symptom | Likely Cause | Fix |
|---------|--------------|-----|
| Login succeeds, refresh logs out | `VITE_API_BASE_URL` set to Render URL (cross-site cookie blocked) | Clear `VITE_API_BASE_URL` in Vercel so requests use `vercel.json` rewrite. |
| `403 CSRF_ORIGIN_MISMATCH` | `CLIENT_ORIGIN` has a trailing slash or wrong scheme | Set exact `https://<vercel-domain>` with no trailing slash. |
| `413 PAYLOAD_TOO_LARGE` on voice upload | Audio parser running after global `1mb` parser | Verify `/api/v1/repolens` and `/api/v1/speakflow` `4mb` parsers stay mounted before `express.json({ limit: "1mb" })` in `app.ts`. |
| Backend exits immediately on Render | Missing `MONGODB_URI`, `JWT_SECRET`, or `COOKIE_SECRET` (<32 chars) | Check Render logs for Zod validation errors and set required secrets. |
| `503` on `/api/v1/health` | MongoDB Atlas unreachable or IP blocked | Check `MONGODB_URI` and Atlas Network Access allowlist. |
| GitHub `403` rate limit in RepoLens | Unauthenticated 60 req/hr GitHub limit | Set optional `GITHUB_TOKEN` on Render. |

