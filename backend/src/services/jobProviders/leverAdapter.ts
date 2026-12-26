import { JOB_PROVIDER_TIMEOUT_MS, type JobBoardConfig } from "../../config/jobBoards.js";
import { htmlToSafeText } from "../../utils/safeText.js";
import {
  detectExplicitWorkMode,
  type NormalizedJobPosting,
  type ProviderFetchResult,
} from "./types.js";

interface LeverPosting {
  id?: string;
  text?: string;
  hostedUrl?: string;
  descriptionPlain?: string;
  description?: string;
  createdAt?: number;
  workplaceType?: string;
  categories?: {
    location?: string;
    department?: string;
    commitment?: string;
  };
}

export function normalizeLeverJobs(
  board: JobBoardConfig,
  payload: unknown,
): NormalizedJobPosting[] {
  if (!Array.isArray(payload)) {
    throw new Error("INVALID_LEVER_RESPONSE");
  }

  const out: NormalizedJobPosting[] = [];
  for (const job of payload as LeverPosting[]) {
    const id = typeof job.id === "string" ? job.id.trim() : "";
    const title = typeof job.text === "string" ? job.text.trim() : "";
    const url = typeof job.hostedUrl === "string" ? job.hostedUrl.trim() : "";
    if (!id || !title || !url.startsWith("https://")) continue;

    const rawDesc =
      typeof job.description === "string"
        ? job.description
        : typeof job.descriptionPlain === "string"
          ? job.descriptionPlain
          : "";
    const descText =
      typeof job.descriptionPlain === "string" && job.descriptionPlain.trim()
        ? job.descriptionPlain.trim()
        : htmlToSafeText(rawDesc);

    const location = job.categories?.location?.trim() ?? "";
    const workplace = job.workplaceType?.trim() ?? "";
    const parsedDate =
      typeof job.createdAt === "number" && Number.isFinite(job.createdAt)
        ? new Date(job.createdAt)
        : null;

    out.push({
      provider: "lever",
      externalId: id,
      companyName: board.companyName,
      boardId: board.boardId,
      title,
      originalDescription: rawDesc,
      descriptionText: descText,
      location,
      workMode: detectExplicitWorkMode(`${workplace} ${location}`),
      employmentType: job.categories?.commitment?.trim() ?? "",
      department: job.categories?.department?.trim() ?? "",
      experienceRequirements: "",
      salary: null,
      originalUrl: url,
      publishedAt: parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null,
    });
  }
  return out;
}

export async function fetchLeverBoard(board: JobBoardConfig): Promise<ProviderFetchResult> {
  const url = `https://api.lever.co/v0/postings/${encodeURIComponent(board.boardId)}?mode=json`;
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
        provider: "lever",
        boardId: board.boardId,
        postings: [],
        errorCode: "RATE_LIMITED",
        errorMessage: "Lever rate limit reached.",
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        provider: "lever",
        boardId: board.boardId,
        postings: [],
        errorCode: `HTTP_${response.status}`,
        errorMessage: `Lever board returned HTTP ${response.status}.`,
      };
    }

    const payload: unknown = await response.json();
    return {
      ok: true,
      provider: "lever",
      boardId: board.boardId,
      postings: normalizeLeverJobs(board, payload),
    };
  } catch (err: unknown) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      provider: "lever",
      boardId: board.boardId,
      postings: [],
      errorCode: isAbort ? "TIMEOUT" : "FETCH_ERROR",
      errorMessage: isAbort ? "Lever request timed out." : "Failed to fetch or parse Lever board.",
    };
  } finally {
    clearTimeout(timer);
  }
}

