import { getSarvamJson, postSarvamJson } from "../../services/sarvamClient.js";
import type { SupportedLanguageCode } from "../speakflow/language/language.registry.js";

export const SARVAM_DUBBING_BASE = "https://api.sarvam.ai/dubbing/jobs";

interface CreateDubbingResponse {
  job_id?: string;
  upload_url?: string;
}

interface LiveStatusResponse {
  data?: {
    status?: string;
    progress?: number;
    current_step?: string;
  };
  status?: string;
  progress?: number;
}

interface ExportStatusResponse {
  data?: unknown;
  exports?: unknown;
}

/**
 * Step 1: Create a Sarvam Content Studio Dubbing job.
 * Always keeps editor_flow: false (auto-export, half the cost of true).
 */
export async function createSarvamDubbingJob(params: {
  sourceLanguageCode: string;
  targetLanguageCodes: SupportedLanguageCode[];
  title: string;
}): Promise<
  { ok: true; jobId: string; uploadUrl: string } | { ok: false; code: string }
> {
  const res = await postSarvamJson<CreateDubbingResponse>(
    SARVAM_DUBBING_BASE,
    {
      source_language_code: params.sourceLanguageCode,
      target_language_codes: params.targetLanguageCodes,
      name: params.title,
      editor_flow: false,
    },
    20_000,
    0,
  );
  if (!res.ok) return { ok: false, code: res.code };
  const jobId = res.data.job_id?.trim();
  const uploadUrl = res.data.upload_url?.trim();
  if (!jobId || !uploadUrl) return { ok: false, code: "INVALID_AI_OUTPUT" };
  return { ok: true, jobId, uploadUrl };
}

/**
 * Step 3: Start a Dubbing job after the browser PUTs media directly to upload_url.
 */
export async function startSarvamDubbingJob(
  jobId: string,
): Promise<{ ok: true } | { ok: false; code: string }> {
  const res = await postSarvamJson<Record<string, unknown>>(
    `${SARVAM_DUBBING_BASE}/${encodeURIComponent(jobId)}/start`,
    {},
    20_000,
    0,
  );
  if (!res.ok) return { ok: false, code: res.code };
  return { ok: true };
}

/**
 * Step 4: Poll pipeline progress (live-status).
 */
export async function getSarvamDubbingLiveStatus(
  jobId: string,
): Promise<
  { ok: true; status: string; progressPercent: number; currentStep: string } | { ok: false; code: string }
> {
  const res = await getSarvamJson<LiveStatusResponse>(
    `${SARVAM_DUBBING_BASE}/${encodeURIComponent(jobId)}/live-status`,
    15_000,
    1,
  );
  if (!res.ok) return { ok: false, code: res.code };
  const status = res.data.data?.status ?? res.data.status ?? "queued";
  const progress = Math.max(
    0,
    Math.min(100, Math.round(res.data.data?.progress ?? res.data.progress ?? 0)),
  );
  return {
    ok: true,
    status,
    progressPercent: progress,
    currentStep: res.data.data?.current_step ?? "",
  };
}

/**
 * Step 5: Retrieve signed time-limited export download URLs (export-status).
 */
export async function getSarvamDubbingExports(
  jobId: string,
): Promise<{ ok: true; exports: unknown } | { ok: false; code: string }> {
  const res = await getSarvamJson<ExportStatusResponse>(
    `${SARVAM_DUBBING_BASE}/${encodeURIComponent(jobId)}/export-status`,
    15_000,
    1,
  );
  if (!res.ok) return { ok: false, code: res.code };
  return { ok: true, exports: res.data.data ?? res.data.exports ?? res.data };
}

