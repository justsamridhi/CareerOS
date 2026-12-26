import { JOB_PROVIDER_TIMEOUT_MS, type JobBoardConfig } from "../../config/jobBoards.js";
import { htmlToSafeText } from "../../utils/safeText.js";
import {
  detectExplicitWorkMode,
  type NormalizedJobPosting,
  type ProviderFetchResult,
} from "./types.js";

interface AshbyJob {
  id?: string;
  title?: string;
  jobUrl?: string;
  descriptionHtml?: string;
  descriptionPlain?: string;
  location?: string;
  isRemote?: boolean;
  employmentType?: string;
  department?: string;
  publishedAt?: string;
}

interface AshbyResponse {
  jobs?: AshbyJob[];
}

export function normalizeAshbyJobs(
  board: JobBoardConfig,
  payload: unknown,
): NormalizedJobPosting[] {
  const data = payload as AshbyResponse | null;
  if (!data || !Array.isArray(data.jobs)) {
    throw new Error("INVALID_ASHBY_RESPONSE");
  }

  const out: NormalizedJobPosting[] = [];
  for (const job of data.jobs) {
    const id = typeof job.id === "string" ? job.id.trim() : "";
    const title = typeof job.title === "string" ? job.title.trim() : "";
    const url = typeof job.jobUrl === "string" ? job.jobUrl.trim() : "";
    if (!id || !title || !url.startsWith("https://")) continue;

    const rawDesc =
      typeof job.descriptionHtml === "string"
        ? job.descriptionHtml
        : typeof job.descriptionPlain === "string"
          ? job.descriptionPlain
          : "";
    const descText =
      typeof job.descriptionPlain === "string" && job.descriptionPlain.trim()
        ? job.descriptionPlain.trim()
        : htmlToSafeText(rawDesc);

    const location = typeof job.location === "string" ? job.location.trim() : "";
    const workMode = job.isRemote === true ? "remote" : detectExplicitWorkMode(location);
    const parsedDate = job.publishedAt ? new Date(job.publishedAt) : null;

    out.push({
      provider: "ashby",
      externalId: id,
      companyName: board.companyName,
      boardId: board.boardId,
      title,
      originalDescription: rawDesc,
      descriptionText: descText,
      location,
      workMode,
      employmentType: typeof job.employmentType === "string" ? job.employmentType.trim() : "",
      department: typeof job.department === "string" ? job.department.trim() : "",
      experienceRequirements: "",
      salary: null,
      originalUrl: url,
      publishedAt: parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null,
    });
  }
  return out;
}

export async function fetchAshbyBoard(board: JobBoardConfig): Promise<ProviderFetchResult> {
  const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board.boardId)}`;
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
        provider: "ashby",
        boardId: board.boardId,
        postings: [],
        errorCode: "RATE_LIMITED",
        errorMessage: "Ashby rate limit reached.",
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        provider: "ashby",
        boardId: board.boardId,
        postings: [],
        errorCode: `HTTP_${response.status}`,
        errorMessage: `Ashby board returned HTTP ${response.status}.`,
      };
    }

    const payload: unknown = await response.json();
    return {
      ok: true,
      provider: "ashby",
      boardId: board.boardId,
      postings: normalizeAshbyJobs(board, payload),
    };
  } catch (err: unknown) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      provider: "ashby",
      boardId: board.boardId,
      postings: [],
      errorCode: isAbort ? "TIMEOUT" : "FETCH_ERROR",
      errorMessage: isAbort ? "Ashby request timed out." : "Failed to fetch or parse Ashby board.",
    };
  } finally {
    clearTimeout(timer);
  }
}

