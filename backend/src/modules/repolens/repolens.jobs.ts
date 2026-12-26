import {
  analyzeRepo,
  chunkFilesByFolder,
  estimateTokens,
  type RepoFacts,
} from "./repolens.analyze.js";
import { hashContent, loadRepoContents, loadRepoTree } from "./repolens.github.js";
import {
  RepoAnalysisModel,
  RepoChunkCacheModel,
  RepoJobModel,
} from "./repolens.models.js";
import {
  scoreFileImportanceWithPrism,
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
export async function runRepoAnalysisJob(jobId: string): Promise<void> {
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

    // Reuse cached analysis if the exact same user, owner, repo, commitSha, and language exist.
    const existing = await RepoAnalysisModel.findOne({
      userId: job.userId,
      owner: job.owner.toLowerCase(),
      repo: job.repo.toLowerCase(),
      commitSha: tree.sha,
      language: job.language,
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

    await updateJob(25, "Ranking and downloading important files…");
    void scoreFileImportanceWithPrism(
      fullName,
      tree.files.map((f) => f.path),
    );
    const loaded = await loadRepoContents(job.owner, job.repo, tree.sha, tree.files, {
      onProgress: (done, total) => {
        const pct = 25 + Math.round((done / Math.max(1, total)) * 25);
        void RepoJobModel.findByIdAndUpdate(jobId, {
          $set: { progressPercent: pct, stageLabel: `Reading files (${done}/${total})…` },
        }).exec();
      },
    });

    const facts = analyzeRepo(tree.files, loaded.contents);
    if (!facts.fileCount || Object.keys(loaded.contents).length === 0) {
      throw new Error("No readable code files found in this repository.");
    }

    // Map phase: summarize folder chunks with SHA-256 content-hash caching
    await updateJob(55, "Summarising code chunks…");
    const chunks = chunkFilesByFolder(loaded.contents, 3200);
    const folderNotes = new Map<string, string[]>();

    for (let i = 0; i < Math.min(chunks.length, 16); i++) {
      const ch = chunks[i]!;
      const cHash = hashContent(ch.content);
      const cached = await RepoChunkCacheModel.findOne({ contentHash: cHash }).lean().exec();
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
        const list = folderNotes.get(ch.folder) ?? [];
        list.push(summary);
        folderNotes.set(ch.folder, list);
      }
      const pct = 55 + Math.round(((i + 1) / Math.max(1, Math.min(chunks.length, 16))) * 20);
      await updateJob(pct, `Summarising folder ${ch.folder}…`);
    }

    const folderSummariesText = [...folderNotes.entries()]
      .map(([folder, notes]) => `Folder ${folder}: ${notes.join(" ")}`)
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
    const [summary, ...questions] = await Promise.all(
      [storyRes.story.summary, ...storyRes.story.questions.slice(0, 3)].map((t) =>
        translateRepoText(t, job.language),
      ),
    );

    const analysis = await RepoAnalysisModel.create({
      userId: job.userId,
      repoUrl: job.repoUrl,
      owner: job.owner.toLowerCase(),
      repo: job.repo.toLowerCase(),
      fullName,
      commitSha: tree.sha,
      language: job.language,
      truncated: tree.truncated,
      filesRead: Object.keys(loaded.contents).length,
      facts,
      summary,
      modules: storyRes.story.modules.slice(0, 8),
      slides: storyRes.story.slides.slice(0, 5),
      questions,
      digestText: buildRepoDigest(fullName, loaded.contents),
      mermaidDiagram: buildValidatedMermaidDiagram(facts),
    });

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

