import { env } from "../../../config/env.js";
import { getSarvamJson, postSarvamJson, type SarvamErrorCode } from "../../../services/sarvamClient.js";
import type { TranscriptionMode } from "./language.registry.js";

const BATCH_STT_BASE = "https://api.sarvam.ai/speech-to-text/job/v1";

interface InitJobResponse {
  job_id?: string;
  job_state?: string;
}

interface UploadUrlsResponse {
  upload_urls?: Record<string, { file_url?: string }>;
}

interface BatchStatusResponse {
  job_id?: string;
  job_state?: string;
  total_files?: number;
  successful_files_count?: number;
  failed_files_count?: number;
  job_details?: Array<{ file_name?: string; status?: string }>;
}

export type BatchSttInitResult =
  | { ok: true; jobId: string; state: string }
  | { ok: false; code: SarvamErrorCode | "MISSING_JOB_ID" | "UPLOAD_FAILED" };

export async function startBatchSttPipeline(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  mode: TranscriptionMode;
}): Promise<BatchSttInitResult> {
  // 1. Init job
  const initRes = await postSarvamJson<InitJobResponse>(
    BATCH_STT_BASE,
    {
      job_parameters: {
        model: env.SARVAM_STT_MODEL,
        mode: params.mode,
      },
    },
    20_000,
    1,
  );
  if (!initRes.ok) return { ok: false, code: initRes.code };
  const jobId = initRes.data.job_id?.trim();
  if (!jobId) return { ok: false, code: "MISSING_JOB_ID" };

  // 2. Request presigned upload URL
  const urlsRes = await postSarvamJson<UploadUrlsResponse>(
    `${BATCH_STT_BASE}/upload-files`,
    {
      job_id: jobId,
      files: [params.fileName],
    },
    20_000,
    1,
  );
  if (!urlsRes.ok) return { ok: false, code: urlsRes.code };
  const uploadUrl = urlsRes.data.upload_urls?.[params.fileName]?.file_url;
  if (!uploadUrl || !uploadUrl.startsWith("https://")) {
    return { ok: false, code: "UPLOAD_FAILED" };
  }

  // 3. Upload binary audio to presigned URL (PUT)
  try {
    const putRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": params.mimeType,
        "x-ms-blob-type": "BlockBlob",
      },
      body: new Uint8Array(params.buffer),
    });
    if (!putRes.ok) return { ok: false, code: "UPLOAD_FAILED" };
  } catch {
    return { ok: false, code: "UPLOAD_FAILED" };
  }

  // 4. Start job
  const startRes = await postSarvamJson<BatchStatusResponse>(
    `${BATCH_STT_BASE}/${encodeURIComponent(jobId)}/start`,
    {},
    20_000,
    0,
  );
  if (!startRes.ok) return { ok: false, code: startRes.code };

  return {
    ok: true,
    jobId,
    state: startRes.data.job_state ?? "Running",
  };
}

export async function getBatchSttStatus(jobId: string) {
  return getSarvamJson<BatchStatusResponse>(
    `${BATCH_STT_BASE}/${encodeURIComponent(jobId)}`,
    15_000,
    1,
  );
}

