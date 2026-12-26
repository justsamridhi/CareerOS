import { useEffect, useMemo, useState } from "react";
import { Network, X } from "lucide-react";
import {
  repolensApi,
  type RepoAnalysisDetailDto,
  type RepoUserFeatureDto,
} from "../../../services/repolensApi";

const NON_FEATURE_SEGMENTS = new Set([
  "(root)",
  "backend",
  "frontend",
  "src",
  "app",
  "tests",
  "test",
  "__tests__",
  "docs",
  "scripts",
  "config",
  "utils",
  "lib",
  "shared",
  "common",
  "middleware",
  "models",
  "routes",
  "services",
  "components",
  "pages",
  "assets",
  "public",
  "types",
  "styles",
  "hooks",
]);

function isUserFeatureId(id: string): boolean {
  const leaf = (id.split("/").filter(Boolean).pop() ?? id).toLowerCase();
  return Boolean(leaf) && !NON_FEATURE_SEGMENTS.has(leaf);
}

function humanName(id: string): string {
  const leaf = id.split("/").filter(Boolean).pop() ?? id;
  return leaf.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function shortFileName(file: string): string {
  return file.split("/").pop() ?? file;
}

function classifyStackFallback(name: string): "Frontend" | "Backend" | "Database" | "AI" | "Testing" {
  const s = name.toLowerCase();
  if (/react|next|vue|vite|tailwind|typescript|router|zustand|xyflow|elk/.test(s)) return "Frontend";
  if (/mongo|mongoose|prisma|postgres|redis|supabase|sqlalchemy/.test(s)) return "Database";
  if (/sarvam|openai|anthropic|langchain/.test(s)) return "AI";
  if (/vitest|jest|playwright|testing|supertest|pytest/.test(s)) return "Testing";
  return "Backend";
}

interface RepoLensOverviewProps {
  analysis: RepoAnalysisDetailDto;
  onSeeInDiagram: (query: string) => void;
}

export function RepoLensOverview({ analysis, onSeeInDiagram }: RepoLensOverviewProps) {
  const [userFeatures, setUserFeatures] = useState<RepoUserFeatureDto[]>(
    analysis.overview?.userFeatures ?? [],
  );
  const [loadingFeatures, setLoadingFeatures] = useState(false);
  const [selectedFeature, setSelectedFeature] = useState<RepoUserFeatureDto | null>(null);
  const [showAnalysisDetails, setShowAnalysisDetails] = useState(false);
  const [selectedTech, setSelectedTech] = useState<{ name: string; file: string } | null>(null);

  useEffect(() => {
    const cached = analysis.overview?.userFeatures;
    if (cached && cached.length > 0) {
      setUserFeatures(cached);
      return;
    }

    let cancelled = false;
    setLoadingFeatures(true);
    void repolensApi.generateUserFeatures(analysis.id, false).then((res) => {
      if (cancelled) return;
      setLoadingFeatures(false);
      if (res.ok) setUserFeatures(res.data.userFeatures);
    });
    return () => {
      cancelled = true;
    };
  }, [analysis.id, analysis.overview?.userFeatures]);

  // Build fallback list only from real user-feature directories (never backend/frontend/tests).
  const displayFeatures = useMemo<RepoUserFeatureDto[]>(() => {
    if (userFeatures.length > 0) return userFeatures;
    return (analysis.facts.features ?? [])
      .filter((f) => isUserFeatureId(f.id))
      .slice(0, 8)
      .map((f) => {
        const key = (f.id.split("/").pop() ?? f.id).toLowerCase();
        const modInfo = analysis.modules.find(
          (m) =>
            m.name.toLowerCase() === f.id.toLowerCase() ||
            m.name.toLowerCase().includes(key),
        );
        return {
          id: f.id,
          name: humanName(f.id),
          summary: modInfo?.role ?? "",
          howItWorks: "",
          keyFiles: f.files.slice(0, 6),
          routes: analysis.facts.routes.filter((r) => r.toLowerCase().includes(key)).slice(0, 5),
          models: analysis.facts.models
            .filter((m) => m.file.toLowerCase().includes(key) || m.name.toLowerCase().includes(key))
            .map((m) => m.name)
            .slice(0, 4),
        };
      });
  }, [userFeatures, analysis.facts, analysis.modules]);

  const stackGroups = useMemo(() => {
    if (analysis.overview?.stackGrouped && analysis.overview.stackGrouped.length > 0) {
      return analysis.overview.stackGrouped;
    }
    const order = ["Frontend", "Backend", "Database", "AI", "Testing"] as const;
    const map = new Map<string, Array<{ name: string; file: string }>>();
    for (const s of analysis.facts.stack) {
      const cat = classifyStackFallback(s);
      const list = map.get(cat) ?? [];
      list.push({ name: s, file: "Detected from project dependencies" });
      map.set(cat, list);
    }
    return order
      .filter((c) => (map.get(c)?.length ?? 0) > 0)
      .map((category) => ({ category, items: map.get(category)! }));
  }, [analysis.overview?.stackGrouped, analysis.facts.stack]);

  const skip = analysis.facts.skipReport;
  const totalSkipped =
    skip.ignoredDir +
    skip.secret +
    skip.binary +
    skip.lockfile +
    skip.oversized +
    skip.nonCode +
    skip.overBudget;

  const oneLinePurpose = analysis.summary.split(/(?<=[.!?])\s+/)[0] ?? analysis.summary;
  const plainBody = [
    analysis.overview?.whatItDoes || analysis.summary,
    analysis.overview?.whoItIsFor ? `Built for: ${analysis.overview.whoItIsFor}` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="space-y-8">
      {/* 1. One-line purpose + 2-3 plain sentences */}
      <section className="space-y-2.5">
        <h3 className="text-xl font-semibold leading-snug text-[#0B2545] sm:text-2xl">
          {oneLinePurpose}
        </h3>
        <p className="max-w-3xl text-sm leading-relaxed text-[#45515E]">{plainBody}</p>
      </section>

      {/* 2. Slim row of 4 numbers + subtle Analysis details link */}
      <section className="space-y-2">
        <div className="grid grid-cols-2 gap-4 rounded-2xl border border-[#0B2545]/10 bg-[#FAF6F0]/75 px-5 py-4 sm:grid-cols-4">
          <div>
            <p className="text-2xl font-semibold text-[#0B2545]">{displayFeatures.length}</p>
            <p className="text-sm text-[#5A6470]">Features</p>
          </div>
          <div>
            <p className="text-2xl font-semibold text-[#0B2545]">{analysis.facts.routes.length}</p>
            <p className="text-sm text-[#5A6470]">API routes</p>
          </div>
          <div>
            <p className="text-2xl font-semibold text-[#0B2545]">{analysis.facts.models.length}</p>
            <p className="text-sm text-[#5A6470]">Database models</p>
          </div>
          <div>
            <p className="text-2xl font-semibold text-[#0B2545]">{analysis.filesRead}</p>
            <p className="text-sm text-[#5A6470]">Files</p>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowAnalysisDetails(true)}
            className="text-xs font-medium text-[#2E6F9E] hover:underline"
          >
            Analysis details
          </button>
        </div>
      </section>

      {/* 3. Feature cards (2 per row) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-lg font-semibold text-[#0B2545]">Features</h4>
          {loadingFeatures && (
            <span className="text-xs text-[#5A6470]">Writing descriptions…</span>
          )}
        </div>

        {displayFeatures.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {displayFeatures.map((feat) => (
              <article
                key={feat.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#0B2545]/10 bg-white p-5 shadow-sm"
              >
                <div className="space-y-2">
                  <h5 className="text-base font-semibold text-[#0B2545]">{feat.name}</h5>
                  <p className="text-sm leading-relaxed text-[#45515E]">
                    {feat.summary || "Select Details to inspect the code for this feature."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedFeature(feat)}
                  className="inline-flex w-fit items-center rounded-full border border-[#2E6F9E]/35 px-4 py-1.5 text-sm font-medium text-[#2E6F9E] hover:bg-[#DCEBF5]/45"
                >
                  Details
                </button>
              </article>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#5A6470]">
            No distinct user features were identified in this repository. Check the Explore tab for the folder tree and code flow.
          </p>
        )}
      </section>

      {/* 4. Tech stack as one compact grouped row */}
      {stackGroups.length > 0 && (
        <section className="space-y-3 border-t border-[#0B2545]/10 pt-5">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {stackGroups.map((g) => (
              <div key={g.category} className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#5A6470]">
                  {g.category}:
                </span>
                {g.items.map((item) => {
                  const active = selectedTech?.name === item.name;
                  return (
                    <button
                      key={`${g.category}-${item.name}`}
                      type="button"
                      onClick={() => setSelectedTech(active ? null : item)}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                        active
                          ? "bg-[#2E6F9E] text-white"
                          : "bg-[#DCEBF5]/60 text-[#0B2545] hover:bg-[#DCEBF5]"
                      }`}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          {selectedTech && (
            <p className="text-xs text-[#45515E]">
              <strong>{selectedTech.name}</strong> detected in{" "}
              <span className="font-mono text-[#2E6F9E]" title={selectedTech.file}>
                {selectedTech.file}
              </span>
            </p>
          )}
        </section>
      )}

      {/* Feature Details Side Drawer */}
      {selectedFeature && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedFeature.name} details`}
          className="fixed inset-0 z-50 flex justify-end bg-[#0B2545]/35"
          onClick={() => setSelectedFeature(null)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col gap-5 overflow-y-auto bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#0B2545]/10 pb-4">
              <div>
                <h4 className="text-xl font-semibold text-[#0B2545]">{selectedFeature.name}</h4>
                <p className="mt-1 text-sm text-[#45515E]">{selectedFeature.summary}</p>
              </div>
              <button
                type="button"
                aria-label="Close feature details"
                onClick={() => setSelectedFeature(null)}
                className="rounded-full p-1.5 text-[#5A6470] hover:bg-[#FAF6F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedFeature.howItWorks && (
              <section className="space-y-1.5">
                <h5 className="text-xs font-semibold uppercase tracking-wide text-[#5A6470]">
                  How it works
                </h5>
                <p className="text-sm leading-relaxed text-[#1E242B]">
                  {selectedFeature.howItWorks}
                </p>
              </section>
            )}

            <section className="space-y-2">
              <h5 className="text-xs font-semibold uppercase tracking-wide text-[#5A6470]">
                Key files
              </h5>
              <ul className="flex flex-wrap gap-1.5">
                {selectedFeature.keyFiles.map((file) => (
                  <li key={file}>
                    <span
                      title={file}
                      className="inline-block rounded-lg bg-[#FAF6F0] px-2.5 py-1 font-mono text-xs text-[#0B2545]"
                    >
                      {shortFileName(file)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {selectedFeature.routes.length > 0 && (
              <section className="space-y-2">
                <h5 className="text-xs font-semibold uppercase tracking-wide text-[#5A6470]">
                  API routes
                </h5>
                <ul className="space-y-1 font-mono text-xs text-[#2E6F9E]">
                  {selectedFeature.routes.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </section>
            )}

            {selectedFeature.models.length > 0 && (
              <section className="space-y-2">
                <h5 className="text-xs font-semibold uppercase tracking-wide text-[#5A6470]">
                  Database models
                </h5>
                <ul className="flex flex-wrap gap-1.5">
                  {selectedFeature.models.map((m) => (
                    <li
                      key={m}
                      className="rounded-full bg-[#DCEBF5]/60 px-3 py-0.5 text-xs font-medium text-[#0B2545]"
                    >
                      {m}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="mt-auto pt-4">
              <button
                type="button"
                onClick={() => {
                  const query = selectedFeature.id.split("/").pop() ?? selectedFeature.name;
                  setSelectedFeature(null);
                  onSeeInDiagram(query);
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#2E6F9E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B2545]"
              >
                <Network className="h-4 w-4" /> See in diagram
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Analysis details modal (skipped files & token count) */}
      {showAnalysisDetails && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Analysis details"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2545]/40 p-4"
          onClick={() => setShowAnalysisDetails(false)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-base font-semibold text-[#0B2545]">Analysis details</h4>
              <button
                type="button"
                aria-label="Close analysis details"
                onClick={() => setShowAnalysisDetails(false)}
                className="rounded-full p-1 text-[#5A6470] hover:bg-[#FAF6F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5 text-sm text-[#1E242B]">
              <p className="flex justify-between"><span>Files in Git tree</span><strong>{skip.totalInTree}</strong></p>
              <p className="flex justify-between"><span>Approx tokens read</span><strong>{analysis.facts.approxTokens.toLocaleString()}</strong></p>
              <p className="flex justify-between"><span>Commit</span><span className="font-mono text-xs">{analysis.commitSha.slice(0, 12)}</span></p>
            </div>

            <div className="space-y-1.5 border-t border-[#0B2545]/10 pt-3 text-sm text-[#45515E]">
              <p className="font-semibold text-[#0B2545]">Skipped files ({totalSkipped})</p>
              <p className="flex justify-between"><span>Ignored directories</span><strong>{skip.ignoredDir}</strong></p>
              <p className="flex justify-between"><span>Secret files</span><strong>{skip.secret}</strong></p>
              <p className="flex justify-between"><span>Binary assets</span><strong>{skip.binary}</strong></p>
              <p className="flex justify-between"><span>Lock files</span><strong>{skip.lockfile}</strong></p>
              <p className="flex justify-between"><span>Oversized files</span><strong>{skip.oversized}</strong></p>
              <p className="flex justify-between"><span>Non-code files</span><strong>{skip.nonCode}</strong></p>
              <p className="flex justify-between"><span>Over file budget</span><strong>{skip.overBudget}</strong></p>
            </div>

            {analysis.facts.omittedChunks && analysis.facts.omittedChunks.length > 0 && (
              <div className="rounded-xl bg-[#FAF6F0] p-3 text-xs text-[#45515E]">
                <p className="font-semibold text-[#0B2545]">
                  {analysis.facts.omittedChunks.length} chunk(s) omitted by budget
                </p>
                <ul className="mt-1 space-y-0.5">
                  {analysis.facts.omittedChunks.slice(0, 6).map((c) => (
                    <li key={c.id}>• {c.id} ({c.reason.replace("_", " ")})</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
