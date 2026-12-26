import {
  getSarvamJson,
  postSarvamMultipart,
  SARVAM_DOC_AI_BASE,
  type SarvamErrorCode,
} from "./sarvamClient.js";

const DOC_AI_TIMEOUT_MS = 30_000;
const DEFAULT_POLL_INTERVAL_MS = 2_000;
const DEFAULT_MAX_POLLS = 15;

export type DocAiJobState =
  | "pending"
  | "accepted"
  | "running"
  | "completed"
  | "partially_completed"
  | "failed"
  | "rejected";

interface DocAiSubmitResponse {
  job_id?: string;
}

interface DocAiStatusResponse {
  status?: string;
  job_state?: string;
}

interface DocAiBlock {
  text?: string;
}

interface DocAiPage {
  blocks?: DocAiBlock[];
  text?: string;
}

interface DocAiResultsResponse {
  pages?: DocAiPage[];
  text?: string;
  markdown?: string;
}

export type DocAiParseResult =
  | {
      ok: true;
      jobId: string;
      status: "completed" | "partially_completed";
      extractedText: string;
    }
  | {
      ok: false;
      code: SarvamErrorCode | "JOB_FAILED" | "JOB_REJECTED" | "POLL_TIMEOUT" | "EMPTY_TEXT" | "MISSING_JOB_ID";
      jobId?: string;
    };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractTextFromResults(payload: DocAiResultsResponse): string {
  if (typeof payload.markdown === "string" && payload.markdown.trim()) {
    return payload.markdown.trim();
  }
  if (typeof payload.text === "string" && payload.text.trim()) {
    return payload.text.trim();
  }
  if (Array.isArray(payload.pages)) {
    const chunks: string[] = [];
    for (const page of payload.pages) {
      if (typeof page.text === "string" && page.text.trim()) {
        chunks.push(page.text.trim());
      } else if (Array.isArray(page.blocks)) {
        for (const block of page.blocks) {
          if (typeof block.text === "string" && block.text.trim()) {
            chunks.push(block.text.trim());
          }
        }
      }
    }
    return chunks.join("\n").trim();
  }
  return "";
}

/**
 * Submits a file to Sarvam Document AI (POST /doc-ai/v1/job/parse), polls status until
 * a terminal state is reached, and retrieves extracted text blocks.
 * Never logs raw document contents or extracted personal text.
 */
export async function parseDocumentWithSarvam(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  pollIntervalMs?: number;
  maxPolls?: number;
}): Promise<DocAiParseResult> {
  const form = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], { type: params.mimeType });
  form.append("file", blob, params.fileName);

  const submitRes = await postSarvamMultipart<DocAiSubmitResponse>(
    `${SARVAM_DOC_AI_BASE}/job/parse`,
    form,
    DOC_AI_TIMEOUT_MS,
  );
  if (!submitRes.ok) {
    return { ok: false, code: submitRes.code };
  }

  const jobId = submitRes.data.job_id?.trim();
  if (!jobId) {
    return { ok: false, code: "MISSING_JOB_ID" };
  }

  const pollInterval = params.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  const maxPolls = params.maxPolls ?? DEFAULT_MAX_POLLS;
  let terminalStatus: "completed" | "partially_completed" | null = null;

  for (let i = 0; i < maxPolls; i++) {
    const statusRes = await getSarvamJson<DocAiStatusResponse>(
      `${SARVAM_DOC_AI_BASE}/job/${encodeURIComponent(jobId)}/status`,
      15_000,
      1,
    );
    if (!statusRes.ok) {
      return { ok: false, code: statusRes.code, jobId };
    }

    const rawState = (statusRes.data.status ?? statusRes.data.job_state ?? "")
      .trim()
      .toLowerCase();

    if (rawState === "completed" || rawState === "partially_completed") {
      terminalStatus = rawState;
      break;
    }
    if (rawState === "failed") {
      return { ok: false, code: "JOB_FAILED", jobId };
    }
    if (rawState === "rejected") {
      return { ok: false, code: "JOB_REJECTED", jobId };
    }

    if (i < maxPolls - 1 && pollInterval > 0) {
      await sleep(pollInterval);
    }
  }

  if (!terminalStatus) {
    return { ok: false, code: "POLL_TIMEOUT", jobId };
  }

  const resultsRes = await getSarvamJson<DocAiResultsResponse>(
    `${SARVAM_DOC_AI_BASE}/job/${encodeURIComponent(jobId)}/results`,
    20_000,
    1,
  );
  if (!resultsRes.ok) {
    return { ok: false, code: resultsRes.code, jobId };
  }

  const extractedText = extractTextFromResults(resultsRes.data);
  if (!extractedText) {
    return { ok: false, code: "EMPTY_TEXT", jobId };
  }

  return {
    ok: true,
    jobId,
    status: terminalStatus,
    extractedText,
  };
}

