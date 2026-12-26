export type JobProviderName = "greenhouse" | "lever" | "ashby";

export interface JobBoardConfig {
  companyName: string;
  provider: JobProviderName;
  boardId: string;
  website: string;
  industry: string;
  active: boolean;
}

export const JOB_REFRESH_INTERVAL_MS = 12 * 60 * 60 * 1000; // 12 hours
export const JOB_PROVIDER_TIMEOUT_MS = 15_000;

/**
 * Single configurable source of public job-board sources.
 * Start with a small, verifiable set of boards; boards are checked independently on refresh.
 * Do not hardcode company identifiers anywhere else in the codebase.
 */
export const CONFIGURED_JOB_BOARDS: readonly JobBoardConfig[] = [
  {
    companyName: "Stripe",
    provider: "greenhouse",
    boardId: "stripe",
    website: "https://stripe.com",
    industry: "Finance",
    active: true,
  },
  {
    companyName: "Linear",
    provider: "ashby",
    boardId: "linear",
    website: "https://linear.app",
    industry: "Technology",
    active: true,
  },
  {
    companyName: "Spotify",
    provider: "lever",
    boardId: "spotify",
    website: "https://www.spotify.com",
    industry: "Technology",
    active: true,
  },
] as const;

