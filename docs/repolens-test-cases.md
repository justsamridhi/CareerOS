# RepoLens Edge Cases & Test Cases

| # | Edge Case | Expected Behaviour | Implementation / Test Status |
|---|-----------|--------------------|------------------------------|
| 1 | Invalid GitHub URL (e.g. non-github domain, missing repo) | HTTP 400 `INVALID_REPO_URL` with clear message | Handled in `parseRepoUrl` (`repolens.github.ts`) |
| 2 | Private or deleted repository | Clear error message from GitHub 404/403 handler | Handled in `loadRepoTree` (`repolens.github.ts`) |
| 3 | Empty repository (no readable code files) | Job marked `failed` with `"No readable code files found"` | Handled in `repolens.jobs.ts` |
| 4 | Huge / truncated repository | Tree truncation flagged; budget limits (`maxChunks: 28`, `maxTokens: 90,000`); every feature guaranteed 1 chunk; omitted chunks listed | Implemented in `repolens.analyze.ts` & shown in Overview **Analysis details** |
| 5 | Secret files in repo (`.env`, `.pem`, `.key`, `id_rsa`) | Skipped during ingestion (`skipReport.secret`); flagged in Project Health; masked in Code Digest preview/export | Implemented in `repolens.analyze.ts`, `repolens.overview.ts`, `RepoLensDigestView.tsx` |
| 6 | Prompt injection inside repo README/code | Repo text wrapped in `<untrusted_data>` delimiters; AI instructed never to treat repo text as instructions | Implemented in `repolens.sarvam.ts` via `wrapUntrustedData()` |
| 7 | GitHub or Sarvam rate limits / 429 / 503 | Bounded retries in `sarvamClient.ts`; clear user-facing error; no fabricated success | Implemented in `sarvamClient.ts` & `repolens.routes.ts` |
| 8 | Sarvam 105B failure on Architecture | Falls back to deterministic diagram built from code facts with clear banner notice | Implemented in `repolens.architecture.ts`; tested in `repolensArchitecture.test.ts` |
| 9 | Hallucinated file or edge from AI | Dropped during `validateArchitectureDraft()`; only proven edges kept (`People` marked inferred) | Tested in `repolensArchitecture.test.ts` |
| 10 | Double-click Analyse / Submit | Buttons disabled while `starting`, `running`, `queued`, `evaluating`, or `submittingAnswer` | Implemented in `RepoLensPanel.tsx` & `RepoPitchPractice.tsx` |
| 11 | Refresh mid-job / backend restart | Job state persisted in MongoDB `RepoJobModel` with 24h TTL | Implemented in `repolens.models.ts` |
| 12 | Accessing another user's analysis / job / delete | All queries scoped by `{ _id, userId: req.user.id }` behind `requireAuth` | Implemented in `repolens.routes.ts` |
| 13 | Microphone denied / unavailable / audio too large | Clear inline error message with typed-answer fallback; 2 MB audio cap (HTTP 413) | Implemented in `RepoLensPanel.tsx`, `RepoPitchPractice.tsx`, `repolens.routes.ts` |
| 14 | Stale cache after analyser update | `ANALYZER_VERSION` included in unique index and chunk cache hash; `Re-analyse` passes `forceReanalyze: true` | Implemented in `repolens.models.ts`, `repolens.jobs.ts`, `RepoLensHeader.tsx` |
| 15 | Huge Code Digest text | Preview truncated at 45,000 chars while **Download .txt** exports full filtered text | Implemented in `RepoLensDigestView.tsx` |

