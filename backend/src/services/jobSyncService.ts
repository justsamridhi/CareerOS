import { createHash } from "node:crypto";
import {
  CONFIGURED_JOB_BOARDS,
  JOB_REFRESH_INTERVAL_MS,
  type JobBoardConfig,
} from "../config/jobBoards.js";
import { CareerRoleModel, type CareerRoleDoc } from "../models/CareerRole.js";
import { JobPostingModel } from "../models/JobPosting.js";
import { EXTRACTION_VERSION } from "./jdExtractor.js";
import {
  classifyOpportunityType,
  computeVerificationStatus,
  isExplicitlyIndiaEligible,
} from "./opportunityClassifier.js";
import { fetchAshbyBoard } from "./jobProviders/ashbyAdapter.js";
import { fetchGreenhouseBoard } from "./jobProviders/greenhouseAdapter.js";
import { fetchLeverBoard } from "./jobProviders/leverAdapter.js";
import type { NormalizedJobPosting, ProviderFetchResult } from "./jobProviders/types.js";

const inFlightBoards = new Set<string>();
const lastBoardRefresh = new Map<string, number>();

export function hashDescription(text: string): string {
  return createHash("sha256").update(text.trim()).digest("hex").slice(0, 32);
}

/**
 * Matches a posting to active CareerRole records using normalized title,
 * typical role aliases, and required skills. Never forces unrelated postings.
 */
export function linkPostingToCareerRoles(
  posting: Pick<NormalizedJobPosting, "title" | "descriptionText">,
  roles: CareerRoleDoc[],
): { slugs: string[]; rationale: string[] } {
  const lowerTitle = posting.title.toLowerCase();
  const lowerDesc = posting.descriptionText.toLowerCase();

  const slugs: string[] = [];
  const rationale: string[] = [];

  for (const role of roles) {
    if (!role.isActive) continue;
    const roleTitleLower = role.title.toLowerCase();
    const aliasMatch = role.typicalRoles.some((alias) =>
      lowerTitle.includes(alias.toLowerCase()),
    );
    const titleMatch = lowerTitle.includes(roleTitleLower);
    const matchedSkills = role.requiredSkills.filter((skill) =>
      lowerDesc.includes(skill.toLowerCase()),
    );

    if (titleMatch) {
      slugs.push(role.slug);
      rationale.push(`Exact title match for ${role.title}`);
    } else if (aliasMatch && matchedSkills.length >= 1) {
      slugs.push(role.slug);
      rationale.push(`Alias title match for ${role.title} with matching skill keywords`);
    } else if (matchedSkills.length >= 3) {
      slugs.push(role.slug);
      rationale.push(`Matched ${matchedSkills.length} required skills for ${role.title}`);
    }
  }

  return { slugs, rationale };
}

async function fetchBoard(board: JobBoardConfig): Promise<ProviderFetchResult> {
  switch (board.provider) {
    case "greenhouse":
      return fetchGreenhouseBoard(board);
    case "lever":
      return fetchLeverBoard(board);
    case "ashby":
      return fetchAshbyBoard(board);
  }
}

export interface BoardSyncSummary {
  provider: string;
  boardId: string;
  companyName: string;
  status: "updated" | "skipped_fresh" | "skipped_in_flight" | "failed";
  fetchedCount: number;
  errorCode?: string;
}

export async function refreshConfiguredJobBoards(options?: {
  force?: boolean;
}): Promise<BoardSyncSummary[]> {
  const activeBoards = CONFIGURED_JOB_BOARDS.filter((b) => b.active);
  const activeRoles = await CareerRoleModel.find({ isActive: true }).exec();
  const summaries: BoardSyncSummary[] = [];
  const now = Date.now();

  for (const board of activeBoards) {
    const key = `${board.provider}:${board.boardId}`;
    if (inFlightBoards.has(key)) {
      summaries.push({
        provider: board.provider,
        boardId: board.boardId,
        companyName: board.companyName,
        status: "skipped_in_flight",
        fetchedCount: 0,
      });
      continue;
    }

    const lastRun = lastBoardRefresh.get(key) ?? 0;
    if (!options?.force && now - lastRun < JOB_REFRESH_INTERVAL_MS) {
      summaries.push({
        provider: board.provider,
        boardId: board.boardId,
        companyName: board.companyName,
        status: "skipped_fresh",
        fetchedCount: 0,
      });
      continue;
    }

    inFlightBoards.add(key);
    try {
      const result = await fetchBoard(board);
      if (!result.ok) {
        // Retain existing cached records on temporary provider failures
        summaries.push({
          provider: board.provider,
          boardId: board.boardId,
          companyName: board.companyName,
          status: "failed",
          fetchedCount: 0,
          errorCode: result.errorCode,
        });
        continue;
      }

      const fetchTime = new Date();
      for (const posting of result.postings) {
        const descHash = hashDescription(posting.descriptionText);
        const linked = linkPostingToCareerRoles(posting, activeRoles);
        const opportunityType = classifyOpportunityType(
          posting.title,
          posting.employmentType,
          posting.department,
        );
        const isIndiaEligible = isExplicitlyIndiaEligible(posting.location, posting.workMode);
        const verificationStatus = computeVerificationStatus({
          isActive: true,
          deadline: null,
          lastVerifiedAt: fetchTime,
          lastSeenAt: fetchTime,
          now: fetchTime,
        });

        const existing = await JobPostingModel.findOne({
          provider: posting.provider,
          externalId: posting.externalId,
        }).exec();

        const descChanged = existing ? existing.descriptionHash !== descHash : true;

        await JobPostingModel.findOneAndUpdate(
          { provider: posting.provider, externalId: posting.externalId },
          {
            $set: {
              companyName: posting.companyName,
              boardId: posting.boardId,
              title: posting.title,
              opportunityType,
              descriptionText: posting.descriptionText,
              originalDescription: posting.originalDescription,
              descriptionHash: descHash,
              location: posting.location,
              isIndiaEligible,
              workMode: posting.workMode,
              employmentType: posting.employmentType,
              department: posting.department,
              industry: board.industry,
              experienceRequirements: posting.experienceRequirements,
              salary: posting.salary,
              originalUrl: posting.originalUrl,
              publishedAt: posting.publishedAt,
              fetchedAt: fetchTime,
              lastSeenAt: fetchTime,
              lastVerifiedAt: fetchTime,
              verificationStatus,
              isActive: true,
              linkedCareerRoleSlugs: linked.slugs,
              linkRationale: linked.rationale,
              ...(descChanged
                ? {
                    extractionStatus: "pending",
                    extractionVersion: EXTRACTION_VERSION,
                  }
                : {}),
            },
          },
          { upsert: true, new: true },
        ).exec();
      }

      lastBoardRefresh.set(key, Date.now());
      summaries.push({
        provider: board.provider,
        boardId: board.boardId,
        companyName: board.companyName,
        status: "updated",
        fetchedCount: result.postings.length,
      });
    } finally {
      inFlightBoards.delete(key);
    }
  }

  return summaries;
}

