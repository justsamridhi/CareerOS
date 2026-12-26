import { JOB_PROVIDER_TIMEOUT_MS, type JobBoardConfig } from "../../config/jobBoards.js";
import { htmlToSafeText } from "../../utils/safeText.js";
import {
  detectExplicitWorkMode,
  type NormalizedJobPosting,
  type ProviderFetchResult,
} from "./types.js";

interface GreenhouseJob {
  id?: number | string;
  title?: string;
  content?: string;
  absolute_url?: string;
  location?: { name?: string };
  updated_at?: string;
  first_published?: string;
  departments?: Array<{ name?: string }>;
}

interface GreenhouseResponse {
  jobs?: GreenhouseJob[];
}

export function normalizeGreenhouseJobs(
  board: JobBoardConfig,
  payload: unknown,
): NormalizedJobPosting[] {
  const data = payload as GreenhouseResponse | null;
  if (!data || !Array.isArray(data.jobs)) {
    throw new Error("INVALID_GREENHOUSE_RESPONSE");
  }

  const out: NormalizedJobPosting[] = [];
  for (const job of data.jobs) {
    const id = job.id !== undefined ? String(job.id).trim() : "";
    const title = typeof job.title === "string" ? job.title.trim() : "";
    const url = typeof job.absolute_url === "string" ? job.absolute_url.trim() : "";
    if (!id || !title || !url.startsWith("https://")) continue;

    const rawDesc = typeof job.content === "string" ? job.content : "";
    const location = typeof job.location?.name === "string" ? job.location.name.trim() : "";
    const department = job.departments?.[0]?.name?.trim() ?? "";
    const dateRaw = job.first_published || job.updated_at;
    const parsedDate = dateRaw ? new Date(dateRaw) : null;

    out.push({
      provider: "greenhouse",
      externalId: id,
      companyName: board.companyName,
      boardId: board.boardId,
      title,
      originalDescription: rawDesc,
      descriptionText: htmlToSafeText(rawDesc),
      location,
      workMode: detectExplicitWorkMode(location),
      employmentType: "",
      department,
      experienceRequirements: "",
      salary: null,
      originalUrl: url,
      publishedAt: parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null,
    });
  }
  return out;
}

export async function fetchGreenhouseBoard(board: JobBoardConfig): Promise<ProviderFetchResult> {
  const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.boardId)}/jobs?content=true`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), JOB_PROVIDER_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });

    if (response.status === 429) {
      return {
        ok: false,
        provider: "greenhouse",
        boardId: board.boardId,
        postings: [],
        errorCode: "RATE_LIMITED",
        errorMessage: "Greenhouse rate limit reached.",
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        provider: "greenhouse",
        boardId: board.boardId,
        postings: [],
        errorCode: `HTTP_${response.status}`,
        errorMessage: `Greenhouse board returned HTTP ${response.status}.`,
      };
    }

    const payload: unknown = await response.json();
    return {
      ok: true,
      provider: "greenhouse",
      boardId: board.boardId,
      postings: normalizeGreenhouseJobs(board, payload),
    };
  } catch (err: unknown) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      provider: "greenhouse",
      boardId: board.boardId,
      postings: [],
      errorCode: isAbort ? "TIMEOUT" : "FETCH_ERROR",
      errorMessage: isAbort
        ? "Greenhouse request timed out."
        : "Failed to fetch or parse Greenhouse board.",
    };
  } finally {
    clearTimeout(timer);
  }
}

