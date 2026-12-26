import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileCode2,
  Folder,
  FolderOpen,
  Search,
} from "lucide-react";
import type {
  DirectoryFileNodeDto,
  DirectoryNodeDto,
  RepoAnalysisDetailDto,
  TypedDependencyEdgeDto,
} from "../../../services/repolensApi";

interface SelectedEntry {
  kind: "folder" | "file";
  path: string;
  name: string;
  fileCount?: number;
  inDegree: number;
  outDegree: number;
  languages?: Record<string, number>;
  language?: string | null;
}

function buildFallbackTree(analysis: RepoAnalysisDetailDto): DirectoryNodeDto {
  const root: DirectoryNodeDto = {
    id: "dir_root",
    name: analysis.repo,
    path: "",
    fileCount: analysis.filesRead,
    totalSize: 0,
    inDegree: 0,
    outDegree: 0,
    languages: {},
    folders: [],
    files: [],
  };

  const folderMap = new Map<string, DirectoryNodeDto>([["", root]]);
  const ensure = (folderPath: string): DirectoryNodeDto => {
    const existing = folderMap.get(folderPath);
    if (existing) return existing;
    const parts = folderPath.split("/");
    const name = parts[parts.length - 1] ?? folderPath;
    const parent = ensure(parts.slice(0, -1).join("/"));
    const node: DirectoryNodeDto = {
      id: `dir_${folderPath}`,
      name,
      path: folderPath,
      fileCount: 0,
      totalSize: 0,
      inDegree: 0,
      outDegree: 0,
      languages: {},
      folders: [],
      files: [],
    };
    folderMap.set(folderPath, node);
    parent.folders.push(node);
    return node;
  };

  const items = analysis.overview?.folderTree ?? analysis.facts.graph.nodes.map((n) => ({ path: n.id, files: n.files }));
  for (const item of items) {
    if (!item.path || item.path === "(root)") continue;
    const node = ensure(item.path);
    node.fileCount = item.files;
  }
  return root;
}

interface RepoDirectoryExplorerProps {
  analysis: RepoAnalysisDetailDto;
  directoryTree: DirectoryNodeDto | null;
  typedEdges: TypedDependencyEdgeDto[];
}

export function RepoDirectoryExplorer({
  analysis,
  directoryTree,
  typedEdges,
}: RepoDirectoryExplorerProps) {
  const tree = useMemo(
    () => directoryTree ?? buildFallbackTree(analysis),
    [directoryTree, analysis],
  );

  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const init = new Set<string>([""]);
    for (const f of tree.folders.slice(0, 6)) init.add(f.path);
    return init;
  });
  const [selected, setSelected] = useState<SelectedEntry>({
    kind: "folder",
    path: "",
    name: analysis.repo,
    fileCount: tree.fileCount,
    inDegree: tree.inDegree,
    outDegree: tree.outDegree,
    languages: tree.languages,
  });

  const query = search.trim().toLowerCase();

  const toggleFolder = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const matchesTree = (node: DirectoryNodeDto): boolean => {
    if (!query) return true;
    if (node.path.toLowerCase().includes(query) || node.name.toLowerCase().includes(query)) return true;
    if (node.files.some((f) => f.path.toLowerCase().includes(query))) return true;
    return node.folders.some(matchesTree);
  };

  const relatedEdges = useMemo(() => {
    const targetPath = selected.path;
    if (!targetPath) return [];
    if (selected.kind === "file") {
      return typedEdges.filter((e) => e.from === targetPath || e.to === targetPath);
    }
    const prefix = `${targetPath}/`;
    return typedEdges.filter(
      (e) =>
        (e.from.startsWith(prefix) && !e.to.startsWith(prefix)) ||
        (e.to.startsWith(prefix) && !e.from.startsWith(prefix)),
    );
  }, [selected, typedEdges]);

  const relatedPaths = useMemo(() => {
    const set = new Set<string>();
    for (const e of relatedEdges) {
      set.add(e.from);
      set.add(e.to);
    }
    return set;
  }, [relatedEdges]);

  const renderFolder = (node: DirectoryNodeDto, depth: number) => {
    if (!matchesTree(node)) return null;
    const isOpen = query ? true : expanded.has(node.path);
    const isSelected = selected.kind === "folder" && selected.path === node.path;

    return (
      <div key={node.id}>
        <div
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
          className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg py-1.5 pr-2 text-xs transition-colors ${
            isSelected ? "bg-[#DCEBF5]/80 font-semibold text-[#0B2545]" : "text-[#1E242B] hover:bg-[#FAF6F0]"
          }`}
          onClick={() => {
            toggleFolder(node.path);
            setSelected({
              kind: "folder",
              path: node.path,
              name: node.name,
              fileCount: node.fileCount,
              inDegree: node.inDegree,
              outDegree: node.outDegree,
              languages: node.languages,
            });
          }}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            {isOpen ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#5A6470]" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#5A6470]" />
            )}
            {isOpen ? (
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#2E6F9E]" />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0 text-[#2E6F9E]" />
            )}
            <span className="truncate font-medium">{node.path ? node.name : analysis.repo}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-[10px] text-[#5A6470]">
            <span>{node.fileCount}</span>
            {(node.inDegree > 0 || node.outDegree > 0) && (
              <span className="font-mono text-[#2E6F9E]">
                ↓{node.inDegree} ↑{node.outDegree}
              </span>
            )}
          </div>
        </div>

        {isOpen && (
          <div>
            {node.folders.map((child) => renderFolder(child, depth + 1))}
            {node.files
              .filter((f) => !query || f.path.toLowerCase().includes(query))
              .slice(0, 40)
              .map((file: DirectoryFileNodeDto) => {
                const fileSelected = selected.kind === "file" && selected.path === file.path;
                const isRelated = relatedPaths.has(file.path) && !fileSelected;
                return (
                  <button
                    key={file.id}
                    type="button"
                    style={{ paddingLeft: `${(depth + 1) * 14 + 22}px` }}
                    onClick={() =>
                      setSelected({
                        kind: "file",
                        path: file.path,
                        name: file.name,
                        inDegree: file.inDegree,
                        outDegree: file.outDegree,
                        language: file.language,
                      })
                    }
                    className={`flex w-full items-center justify-between gap-2 rounded-lg py-1 pr-2 text-left text-xs transition-colors ${
                      fileSelected
                        ? "bg-[#DCEBF5] font-semibold text-[#0B2545]"
                        : isRelated
                          ? "bg-[#E9F3F0] text-[#1E4D35]"
                          : "text-[#45515E] hover:bg-[#FAF6F0]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#5A6470]" />
                      <span className="truncate font-mono text-[11px]">{file.name}</span>
                    </span>
                    {(file.inDegree > 0 || file.outDegree > 0) && (
                      <span className="shrink-0 font-mono text-[10px] text-[#2E6F9E]">
                        ↓{file.inDegree} ↑{file.outDegree}
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        )}
      </div>
    );
  };

  const githubUrl =
    selected.kind === "file"
      ? `${analysis.repoUrl}/blob/${analysis.commitSha}/${selected.path}`
      : `${analysis.repoUrl}/tree/${analysis.commitSha}/${selected.path}`;

  const langEntries = Object.entries(selected.languages ?? {}).sort((a, b) => b[1] - a[1]);
  const langTotal = langEntries.reduce((s, [, c]) => s + c, 0) || 1;

  return (
    <div className="grid gap-4 rounded-3xl border border-[#0B2545]/12 bg-[#FCFBF8] p-4 shadow-sm lg:grid-cols-5">
      {/* Left: nested expandable directory tree */}
      <div className="flex flex-col gap-2.5 lg:col-span-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#5A6470]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search folders and files…"
            className="w-full rounded-full border border-[#0B2545]/15 bg-white py-1.5 pr-3 pl-8 text-xs focus:border-[#2E6F9E] focus:outline-none"
          />
        </div>
        <div className="max-h-[460px] overflow-auto rounded-2xl border border-[#0B2545]/10 bg-white p-2">
          {renderFolder(tree, 0)}
        </div>
      </div>

      {/* Right: selected directory/file inspector */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[#0B2545]/10 bg-white p-4 text-xs lg:col-span-2">
        <div className="space-y-1 border-b border-[#0B2545]/10 pb-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#2E6F9E]">
            {selected.kind}
          </p>
          <p className="text-base font-semibold text-[#0B2545]">{selected.name}</p>
          <p className="break-all font-mono text-[11px] text-[#5A6470]">
            {selected.path || "/"}
          </p>
          <a
            href={githubUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#0B2545] px-3.5 py-1.5 font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
          >
            <span>Open on GitHub</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        {typeof selected.fileCount === "number" && (
          <div className="rounded-xl bg-[#FAF6F0] p-3">
            <p className="text-[10px] font-semibold uppercase text-[#5A6470]">Files in folder</p>
            <p className="mt-0.5 text-lg font-semibold text-[#0B2545]">{selected.fileCount}</p>
          </div>
        )}

        {langEntries.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase text-[#5A6470]">Languages</p>
            {langEntries.slice(0, 5).map(([lang, count]) => (
              <div key={lang} className="flex items-center justify-between text-[11px]">
                <span className="text-[#0B2545]">{lang}</span>
                <span className="text-[#5A6470]">
                  {Math.round((count / langTotal) * 100)}% ({count})
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-1.5 overflow-auto">
          <p className="text-[11px] font-semibold uppercase text-[#5A6470]">
            Verified dependencies ({relatedEdges.length})
          </p>
          {relatedEdges.length > 0 ? (
            <ul className="max-h-48 space-y-1.5">
              {relatedEdges.slice(0, 12).map((e) => (
                <li
                  key={e.id}
                  title={e.evidence}
                  className="rounded-lg border border-[#0B2545]/8 bg-[#FAF6F0]/70 p-2 font-mono text-[10px]"
                >
                  <span className="mr-1.5 rounded bg-[#DCEBF5] px-1.5 py-0.5 font-sans text-[9px] font-semibold text-[#0B2545]">
                    {e.type}
                  </span>
                  <span className="break-all text-[#45515E]">
                    {e.from.split("/").pop()} → {e.to.split("/").pop()}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[#5A6470]">
              {selected.path
                ? "No verified cross-boundary imports detected for this selection."
                : "Select a folder or file to inspect its verified dependencies."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

