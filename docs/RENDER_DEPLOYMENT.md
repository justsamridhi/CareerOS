# CareerOS — Render Blueprint Deployment Guide

This guide deploys **both** the Express/TypeScript backend and React/Vite frontend from the `justsamridhi/CareerOS` monorepo using a single root [render.yaml](file:///E:/CareerOS/render.yaml).

> **Security reminder:** Never place API keys, database URLs, or secrets in `render.yaml`, `frontend/`, or Git.

---

## 1. Root Cause of the Previous Render Backend Build Failure

`backend/package.json` correctly keeps `typescript`, `@types/node`, `@types/express`, `@types/cors`, `@types/bcrypt`, `@types/cookie-parser`, and `@types/jsonwebtoken` in `devDependencies`.

When `NODE_ENV=production` is set in Render's environment, **`npm install` / `npm ci` skips `devDependencies` by default**, so `tsc -p tsconfig.json` fails with missing Node.js and Express type declarations.

**Fix in `render.yaml` (no strictness weakened, reproducible lockfile install):**
```yaml
buildCommand: npm ci --include=dev && npm run build
```
Both `careeros-backend` and `careeros-frontend` use `npm ci --include=dev && npm run build` so builds are deterministic from `package-lock.json`.

---

## 2. Connect GitHub Repo to Render Blueprint

1. Open the **Render Dashboard** → **New +** → **Blueprint**.
2. Connect GitHub repository **`justsamridhi/CareerOS`**, branch **`main`**.
3. Render automatically detects `render.yaml` at the repository root and previews two services:
   - **`careeros-backend`** (Node Web Service, `rootDir: backend`)
   - **`careeros-frontend`** (Static Site, `rootDir: frontend`)
4. Enter the manual secrets prompted by `sync: false` (see Section 3 below), then click **Apply**.

---

## 3. Manual Environment Variables (`sync: false`)

Enter these securely in the Render Dashboard for **`careeros-backend`**:

| Variable | Required? | Notes |
|----------|-----------|-------|
| `CLIENT_ORIGIN` | **Yes** | Exact HTTPS URL of `careeros-frontend` (no trailing slash, e.g. `https://careeros-frontend.onrender.com`). |
| `MONGODB_URI` | **Yes** | Existing MongoDB Atlas connection string. |
| `JWT_SECRET` | **Yes** | Random secret, **at least 32 characters**. |
| `COOKIE_SECRET` | **Yes** | Random secret, **at least 32 characters**. |
| `SARVAM_API_KEY` | **Yes** (for AI) | Backend-only Sarvam API key. |
| `GITHUB_TOKEN` | Optional | Personal access token to raise GitHub API rate limit for RepoLens. |
| `LIVEKIT_URL` | Optional | For SpeakFlow Live Rooms. |
| `LIVEKIT_API_KEY` | Optional | For SpeakFlow Live Rooms. |
| `LIVEKIT_API_SECRET` | Optional | For SpeakFlow Live Rooms. |
| `N8N_WEBHOOK_BASE_URL` | Optional | Only needed if enabling SpeakFlow n8n webhook triggers. |
| `N8N_WEBHOOK_SECRET` | Optional | HMAC secret (≥16 chars) if enabling n8n webhook triggers. |

For **`careeros-frontend`**, `VITE_API_BASE_URL` is intentionally set to `""` (empty) so `/api/*` goes through the same-origin rewrite rule in `render.yaml`, preserving `httpOnly; Secure; SameSite=Lax` cookies in all browsers.

---

## 4. MongoDB Atlas Configuration

1. In MongoDB Atlas **Network Access**, allow Render's outbound IPs (or confirm your existing allowlist permits Render).
2. **Existing databases only — unique index check:**
   In `repolens_analyses`, the unique index includes `analyzerVersion`. Check with `mongosh`:
   ```js
   db.repolens_analyses.getIndexes()
   // If the old index without analyzerVersion exists, drop ONLY that index (never delete documents):
   db.repolens_analyses.dropIndex("userId_1_owner_1_repo_1_commitSha_1_language_1")
   ```
   Mongoose creates `userId_1_owner_1_repo_1_commitSha_1_language_1_analyzerVersion_1` automatically on backend startup.

---

## 5. Deployment Order & URL Verification

1. Wait for **`careeros-backend`** to pass its health check:
   - `GET https://<backend-hostname>/api/v1/health` → HTTP `200`, `"database": "connected"`.
2. **Exact backend hostname check (required):** Render assigns `careeros-backend.onrender.com` only if available; otherwise it appends a random suffix (e.g. `careeros-backend-xxxx.onrender.com`). Copy the exact URL from the Render Dashboard for `careeros-backend` and, if it differs, update the `/api/*` rewrite `destination` in [render.yaml](file:///E:/CareerOS/render.yaml) (and/or in `careeros-frontend` → **Redirects/Rewrites**) and redeploy the frontend.
3. Verify `CLIENT_ORIGIN` on `careeros-backend` matches the exact HTTPS URL of `careeros-frontend` (no trailing slash).
4. **Verify `TRUST_PROXY_HOPS` after deployment:** `render.yaml` leaves `TRUST_PROXY_HOPS` unset so the backend uses its existing default of **`1`**. After both services are live, verify the actual proxy hop count arriving at `careeros-backend` through `https://<frontend-hostname>/api/v1/health` (without logging auth headers/cookies). Only override `TRUST_PROXY_HOPS` on Render if the observed proxy chain requires it.

---

## 6. Post-Deploy Smoke Tests

1. Visit `https://<frontend-hostname>/api/v1/health` → HTTP `200`, `"status": "ok"`.
2. Sign up / sign in, refresh `/workspace`, verify the session persists (`SameSite=Lax` cookie), then sign out and confirm `401`.
3. Test **Career Explorer** (catalogue + Role Match).
4. Test **RepoLens** on a public GitHub repo (**Overview**, **Architecture** `Layered`/`Directories`/`Files`, **Digest**, **Slides** 5-page PDF, **Interview**).
5. Confirm rate limiting behaves correctly for distinct client IPs once you have verified the actual proxy chain (`TRUST_PROXY_HOPS` defaults to `1` initially).

---

## 7. Troubleshooting & Rollback

| Symptom | Cause | Fix |
|---------|-------|-----|
| Build fails with missing `@types/node` or `@types/express` | `devDependencies` skipped under `NODE_ENV=production` | Keep `buildCommand: npm ci --include=dev && npm run build`. |
| Backend exits immediately at startup | Missing `MONGODB_URI`, `JWT_SECRET`, or `COOKIE_SECRET` (<32 chars) | Check Render Logs and set required secrets. |
| `403 CSRF_ORIGIN_MISMATCH` | `CLIENT_ORIGIN` mismatch or trailing slash | Set exact `https://<frontend-hostname>` with no trailing slash. |
| Login succeeds, refresh logs out | `VITE_API_BASE_URL` non-empty (cross-site cookie) or wrong rewrite hostname | Keep `VITE_API_BASE_URL=""` and confirm `/api/*` rewrite destination. |
| `/api/v1/health` returns `503` | MongoDB Atlas unreachable or IP blocked | Verify `MONGODB_URI` and Atlas Network Access. |

**Rollback:** In Render Dashboard, open the affected service → **Events / Deploys** → choose the last healthy deploy → **Rollback to this deploy**.
