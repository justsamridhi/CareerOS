import type { JobProviderName } from "../../config/jobBoards.js";

export type NormalizedWorkMode = "remote" | "hybrid" | "onsite" | "not_stated";

export interface NormalizedJobPosting {
  provider: JobProviderName;
  externalId: string;
  companyName: string;
  boardId: string;
  title: string;
  originalDescription: string;
  descriptionText: string;
  location: string;
  workMode: NormalizedWorkMode;
  employmentType: string;
  department: string;
  experienceRequirements: string;
  salary: string | null;
  originalUrl: string;
  publishedAt: Date | null;
}

export interface ProviderFetchResult {
  ok: boolean;
  provider: JobProviderName;
  boardId: string;
  postings: NormalizedJobPosting[];
  errorCode?: string;
  errorMessage?: string;
}

/**
 * Only returns a work mode when explicitly stated in provider fields or location text.
 * Never infers Remote/Hybrid from general company descriptions.
 */
export function detectExplicitWorkMode(rawValue: string): NormalizedWorkMode {
  const lower = rawValue.toLowerCase();
  if (/\bhybrid\b/.test(lower)) return "hybrid";
  if (/\bremote\b/.test(lower)) return "remote";
  if (/\bon-?site\b|\bin[- ]office\b|\bin[- ]person\b/.test(lower)) return "onsite";
  return "not_stated";
}

