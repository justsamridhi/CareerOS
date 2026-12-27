import { filterGroundedModules } from "../../services/aiOutput.js";
import {
  ANALYZER_VERSION,
  analyzeRepo,
  chunkFilesByFolder,
  estimateTokens,
  selectFeatureChunksWithBudget,
  type ChunkBudgetLimits,
  type RepoFacts,
} from "./repolens.analyze.js";
import { hashContent, loadRepoContents, loadRepoTree } from "./repolens.github.js";
import {
  RepoAnalysisModel,
  RepoChunkCacheModel,
  RepoJobModel,
} from "./repolens.models.js";
import {
  buildCompleteDirectoryTree,
  type DirectoryNode,
} from "./repolens.graph.js";
import { buildCoverageReport } from "./repolens.coverage.js";
import { buildDirectoryMermaid } from "./repolens.mermaid.js";
import { fetchAndExtractRepoTarball } from "./repolens.tarball.js";
import {
  buildFolderTreePreview,
  buildGroupedStack,
  buildProjectHealth,
  buildStartHereFiles,
} from "./repolens.overview.js";
import {
  summarizeChunkWithSarvam,
  synthesizeRepoStoryWithSarvam,
  translateRepoText,
} from "./repolens.sarvam.js";

function sanitizeMermaidId(raw: string): string {
  return "n_" + raw.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 40);
}

/**
 * Builds a validated Mermaid flowchart using ONLY real graph edges detected in code.
 */
export function buildValidatedMermaidDiagram(facts: RepoFacts): string {
  const lines = ["flowchart LR"];
  const nodeIds = new Set<string>();

  for (const node of facts.graph.nodes) {
    const id = sanitizeMermaidId(node.id);
    nodeIds.add(node.id);
    const label = `${node.id} (${node.files})`.replace(/"/g, "'");
    lines.push(`  ${id}["${label}"]`);
  }

  for (const edge of facts.graph.edges) {
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) continue;
    lines.push(`  ${sanitizeMermaidId(edge.from)} -->|${edge.count}| ${sanitizeMermaidId(edge.to)}`);
  }

  return lines.length > 1 ? lines.join("\n") : 'flowchart LR\n  root["Repository"]';
}

/**
 * Builds a Gitingest-style text digest of the folder tree + key file contents.
 */
export function buildRepoDigest(
  fullName: string,
  contents: Record<string, string>,
  maxChars = 120_000,
): string {
  const paths = Object.keys(contents).sort();
  const header = [
    `# Repository Digest: ${fullName}`,
    `Files included: ${paths.length}`,
    `Approx tokens: ${Object.values(contents).reduce((s, t) => s + estimateTokens(t), 0)}`,
    "",
    "## Files",
    ...paths.map((p) => `- ${p}`),
    "",
    "## Contents",
  ].join("\n");

  let body = header;
  for (const p of paths) {
    const piece = `\n\n=== ${p} ===\n${contents[p] ?? ""}`;
    if (body.length + piece.length > maxChars) break;
    body += piece;
  }
  return body;
}

/**
 * Runs the map-reduce RepoLens analysis as a background job with progress updates,
 * SHA-256 chunk caching, and chunk retries.
 */
export async function runRepoAnalysisJob(
  jobId: string,
  budget: ChunkBudgetLimits = {},
  options: { forceReanalyze?: boolean } = {},
): Promise<void> {
  const job = await RepoJobModel.findById(jobId).exec();
  if (!job) return;

  const updateJob = async (progressPercent: number, stageLabel: string) => {
    await RepoJobModel.findByIdAndUpdate(jobId, {
      $set: { status: "running", progressPercent, stageLabel },
    }).exec();
  };

  try {
    await updateJob(10, "Reading repository tree…");
    const tree = await loadRepoTree(job.owner, job.repo);
    const fullName = `${job.owner}/${job.repo}`.toLowerCase();

    // Reuse cached analysis ONLY if user, owner, repo, commitSha, language, AND analyzerVersion match
    // (unless forceReanalyze is requested).
    if (!options.forceReanalyze) {
      const existing = await RepoAnalysisModel.findOne({
        userId: job.userId,
        owner: job.owner.toLowerCase(),
        repo: job.repo.toLowerCase(),
        commitSha: tree.sha,
        language: job.language,
        analyzerVersion: ANALYZER_VERSION,
      }).exec();

      if (existing) {
        await RepoJobModel.findByIdAndUpdate(jobId, {
          $set: {
            status: "completed",
            progressPercent: 100,
            stageLabel: "Loaded cached analysis",
            analysisId: existing._id,
          },
        }).exec();
        return;
      }
    }

    await updateJob(25, "Downloading repository archive…");
    let treeFiles = tree.files;
    let loadedContents: Record<string, string> = {};
    let archiveTruncated = tree.truncated;
    try {
      const extracted = await fetchAndExtractRepoTarball(job.owner, job.repo, tree.sha);
      if (extracted.files.length > 0 && Object.keys(extracted.contents).length > 0) {
        treeFiles = extracted.files;
        loadedContents = extracted.contents;
        archiveTruncated = archiveTruncated || extracted.truncated;
      }
    } catch (err) {
      console.warn("[repolens] tarball download failed; falling back to per-file API", {
        jobId,
        message: err instanceof Error ? err.message : "unknown",
      });
    }

    if (Object.keys(loadedContents).length === 0) {
      const loaded = await loadRepoContents(job.owner, job.repo, tree.sha, tree.files, {
        onProgress: (done, total) => {
          const pct = 25 + Math.round((done / Math.max(1, total)) * 25);
          void RepoJobModel.findByIdAndUpdate(jobId, {
            $set: { progressPercent: pct, stageLabel: `Reading files (${done}/${total})…` },
          })
            .exec()
            .catch(() => {
              // Non-fatal progress tick failure; never crash the backend.
            });
        },
      });
      loadedContents = loaded.contents;
    }

    // Yield to the event loop so polling and other API requests stay responsive.
    await new Promise<void>((resolve) => setImmediate(resolve));
    await updateJob(52, "Analysing repository structure…");
    const analyzeStart = Date.now();
    const facts = analyzeRepo(treeFiles, loadedContents);
    const coverage = buildCoverageReport(Object.keys(loadedContents).length, facts.skipReport);
    console.info("[repolens] static analysis complete", {
      jobId,
      coverage: coverage.label,
      ms: Date.now() - analyzeStart,
    });
    if (!facts.fileCount || Object.keys(loadedContents).length === 0) {
      throw new Error("No readable code files found in this repository.");
    }

    // Map phase: select chunks within configurable chunk/token budgets while guaranteeing
    // every feature gets at least one chunk, and track everything left out.
    await updateJob(55, `${coverage.label} — summarising features…`);
    const allChunks = chunkFilesByFolder(loadedContents, 3200);
    const { selected: chunks, omitted: omittedChunks } = selectFeatureChunksWithBudget(
      allChunks,
      budget,
    );
    facts.omittedChunks = omittedChunks;
    const featureNotes = new Map<string, string[]>();
    const CONCURRENCY = 3;
    const JOB_TIME_LIMIT_MS = 120_000;
    const jobStartedAt = Date.now();
    let timedOutPartial = false;
    let completedChunks = 0;

    for (let i = 0; i < chunks.length; i += CONCURRENCY) {
      if (Date.now() - jobStartedAt > JOB_TIME_LIMIT_MS) {
        timedOutPartial = true;
        console.warn("[repolens] chunking time limit reached; returning partial result", {
          jobId,
          completedChunks,
          totalChunks: chunks.length,
        });
        break;
      }

      const latestJob = await RepoJobModel.findById(jobId).select({ status: 1 }).lean().exec();
      if (latestJob?.status === "cancelled") {
        console.info("[repolens] job cancelled by user", { jobId });
        return;
      }

      const batch = chunks.slice(i, i + CONCURRENCY);
      await Promise.all(
        batch.map(async (ch) => {
          const cHash = hashContent(`${ANALYZER_VERSION}:${ch.content}`);
          const cached = options.forceReanalyze
            ? null
            : await RepoChunkCacheModel.findOne({ contentHash: cHash }).lean().exec();
          let summary = cached?.summary ?? null;

          if (!summary) {
            summary = await summarizeChunkWithSarvam(ch.id, ch.content);
            if (summary) {
              await RepoChunkCacheModel.findOneAndUpdate(
                { contentHash: cHash },
                { $setOnInsert: { contentHash: cHash, summary } },
                { upsert: true },
              ).exec();
            }
          }

          if (summary) {
            const list = featureNotes.get(ch.feature) ?? [];
            list.push(summary);
            featureNotes.set(ch.feature, list);
          }
        }),
      );

      completedChunks += batch.length;
      const pct = 55 + Math.round((completedChunks / Math.max(1, chunks.length)) * 24);
      await updateJob(
        pct,
        `Summarising features (${completedChunks}/${chunks.length})…`,
      );
    }

    const folderSummariesText = [...featureNotes.entries()]
      .map(([feature, notes]) => `Feature ${feature}: ${notes.join(" ")}`)
      .join("\n");

    await updateJob(80, "Generating architecture explanation, slides & questions…");
    const storyRes = await synthesizeRepoStoryWithSarvam({
      repoName: fullName,
      description: tree.description,
      facts,
      folderSummaries: folderSummariesText || facts.keyFiles.join(", "),
    });

    if (!storyRes.ok) {
      throw new Error("AI could not generate the repository explanation right now. Please retry.");
    }

    await updateJob(92, "Translating summary & interview questions…");
    const translatedResults = await Promise.all(
      [storyRes.story.summary, ...storyRes.story.questions.slice(0, 3)].map((t) =>
        translateRepoText(t, job.language),
      ),
    );
    const anyFallback = translatedResults.some((r) => !r.translated);
    if (anyFallback) {
      console.warn("[repolens] one or more translations fell back to original English text", {
        language: job.language,
      });
    }
    const [summaryRes, ...questionResList] = translatedResults;
    const summary = summaryRes?.text ?? storyRes.story.summary;
    const questions = questionResList.map((r) => r.text);

    // Keep only module explanations grounded in actual static-analysis graph nodes or key files.
    const groundedModules = filterGroundedModules(
      storyRes.story.modules.slice(0, 8),
      facts.graph.nodes.map((n) => n.id),
      facts.keyFiles,
    );

    // Build the COMPLETE nested directory tree (never truncated to 24 nodes).
    const directoryTree: DirectoryNode = buildCompleteDirectoryTree(treeFiles, facts);
    (facts as RepoFacts & { directoryTree?: DirectoryNode }).directoryTree = directoryTree;

    const overview = {
      whatItDoes: summary,
      whoItIsFor: tree.description?.trim()
        ? `Users or developers working with: ${tree.description.trim().slice(0, 180)}`
        : "Developers and reviewers exploring this codebase.",
      inferredNote: tree.description?.trim()
        ? "Inferred from repository description and analysed code."
        : "Inferred from analysed code structure (no audience explicitly stated in README).",
      pitch30s: "",
      pitch2m: "",
      startHere: buildStartHereFiles(facts, treeFiles),
      health: buildProjectHealth(treeFiles, loadedContents),
      stackGrouped: buildGroupedStack(loadedContents),
      folderTree: buildFolderTreePreview(treeFiles),
    };

    const filter = {
      userId: job.userId,
      owner: job.owner.toLowerCase(),
      repo: job.repo.toLowerCase(),
      commitSha: tree.sha,
      language: job.language,
      analyzerVersion: ANALYZER_VERSION,
    };

    // Store compact README excerpt + top-file excerpts for architecture synthesis.
    const readmeKey = Object.keys(loadedContents).find((p) => /(^|\/)readme(\.[a-z0-9]+)?$/i.test(p));
    const readmeExcerpt = readmeKey ? (loadedContents[readmeKey] ?? "").slice(0, 4000) : "";
    const topFileExcerpts = facts.keyFiles
      .filter((f) => Boolean(loadedContents[f]))
      .slice(0, 6)
      .map((file) => ({
        file,
        excerpt: (loadedContents[file] ?? "").slice(0, 600),
      }));
    const archContext = { readmeExcerpt, topFileExcerpts };

    const analysis = await RepoAnalysisModel.findOneAndUpdate(
      filter,
      {
        $set: {
          ...filter,
          repoUrl: job.repoUrl,
          fullName,
          truncated: archiveTruncated || timedOutPartial,
          filesRead: Object.keys(loadedContents).length,
          facts,
          summary,
          modules: groundedModules,
          slides: storyRes.story.slides.slice(0, 5),
          questions,
          digestText: buildRepoDigest(fullName, loadedContents),
          mermaidDiagram: buildDirectoryMermaid(directoryTree, facts) || buildValidatedMermaidDiagram(facts),
          overview,
          archContext,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).exec();

    await RepoJobModel.findByIdAndUpdate(jobId, {
      $set: {
        status: "completed",
        progressPercent: 100,
        stageLabel: "Completed",
        analysisId: analysis._id,
      },
    }).exec();
  } catch (err) {
    await RepoJobModel.findByIdAndUpdate(jobId, {
      $set: {
        status: "failed",
        stageLabel: "Failed",
        errorMessage:
          err instanceof Error ? err.message.slice(0, 380) : "Repository analysis failed.",
      },
    }).exec();
  }
}

