import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type NodeTypes,
  type Viewport,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  AlertTriangle,
  ArrowUpRight,
  Copy,
  Download,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RefreshCw,
  Scan,
  Search,
} from "lucide-react";
import {
  repolensApi,
  type ArchGroupIdDto,
  type RepoAnalysisDetailDto,
  type RepoArchitectureDiagramDto,
} from "../../services/repolensApi";

const PALETTE_SWATCHES = [
  { fill: "#E9F3F0", border: "#8EB8AE", title: "#25574D", cardBg: "#F7FBFA", cardBorder: "#9DC2B9" },
  { fill: "#E8F2FA", border: "#88B4D6", title: "#1C4B6E", cardBg: "#F6FAFE", cardBorder: "#9AC0DC" },
  { fill: "#F8F1E5", border: "#D5BE98", title: "#6D542E", cardBg: "#FDFBF6", cardBorder: "#DECBA9" },
  { fill: "#ECEFF4", border: "#9EAAC0", title: "#2D3C54", cardBg: "#F8F9FC", cardBorder: "#AEB9CC" },
  { fill: "#E2EEFA", border: "#86ADCF", title: "#1F4468", cardBg: "#F3F8FE", cardBorder: "#6D9BC7" },
  { fill: "#F4F3F1", border: "#B6B2AC", title: "#4A4641", cardBg: "#FFFFFF", cardBorder: "#C7C3BD" },
];

const KNOWN_GROUP_STYLE: Record<string, (typeof PALETTE_SWATCHES)[number]> = {
  api: PALETTE_SWATCHES[0]!,
  intelligence: PALETTE_SWATCHES[1]!,
  experience: PALETTE_SWATCHES[2]!,
  data: PALETTE_SWATCHES[3]!,
  people: PALETTE_SWATCHES[4]!,
  other: PALETTE_SWATCHES[5]!,
};

function styleForGroup(groupId: string): (typeof PALETTE_SWATCHES)[number] {
  const known = KNOWN_GROUP_STYLE[groupId];
  if (known) return known;
  let hash = 0;
  for (let i = 0; i < groupId.length; i++) hash = (hash * 31 + groupId.charCodeAt(i)) >>> 0;
  return PALETTE_SWATCHES[hash % PALETTE_SWATCHES.length]!;
}

const GROUP_LABEL_FALLBACK: Record<ArchGroupIdDto, string> = {
  people: "PEOPLE",
  experience: "EXPERIENCE",
  api: "API",
  intelligence: "INTELLIGENCE",
  data: "DATA",
  other: "OTHER",
};

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function shortFileName(file: string): string {
  if (file === "(actor)") return "";
  return file.split("/").pop() ?? file;
}

/* -------------------- Custom React Flow Node Types -------------------- */

interface GroupNodeData extends Record<string, unknown> {
  label: string;
  groupId: ArchGroupIdDto;
}
type GroupFlowNode = Node<GroupNodeData, "groupBox">;

function ArchGroupBox({ data }: NodeProps<GroupFlowNode>) {
  const st = styleForGroup(data.groupId);
  return (
    <div
      style={{
        backgroundColor: st.fill,
        borderColor: st.border,
        width: "100%",
        height: "100%",
      }}
      className="rounded-2xl border px-3.5 pt-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]"
    >
      <p
        style={{ color: st.title }}
        className="text-[10px] font-semibold uppercase tracking-[0.14em]"
      >
        {data.label}
      </p>
    </div>
  );
}

interface CardNodeData extends Record<string, unknown> {
  name: string;
  file: string;
  groupId: ArchGroupIdDto;
  isActor: boolean;
  selected: boolean;
  dimmed: boolean;
}
type CardFlowNode = Node<CardNodeData, "archCard">;

function ArchCardNode({ data }: NodeProps<CardFlowNode>) {
  const st = styleForGroup(data.groupId);

  if (data.isActor) {
    return (
      <div
        style={{
          background: "linear-gradient(180deg, #F6FAFF 0%, #D9E8F7 100%)",
          borderColor: data.selected ? "#0B2545" : st.cardBorder,
          borderWidth: data.selected ? 2.5 : 1.5,
          opacity: data.dimmed ? 0.3 : 1,
        }}
        className="flex h-[78px] w-[78px] items-center justify-center rounded-full border text-center shadow-sm transition-all"
      >
        <Handle type="target" position={Position.Top} className="!h-1.5 !w-1.5 !border-0 !bg-transparent" />
        <p className="px-1 text-[11px] font-semibold text-[#0B2545]">{data.name}</p>
        <Handle type="source" position={Position.Bottom} className="!h-1.5 !w-1.5 !border-0 !bg-[#2E6F9E]" />
        <Handle id="left" type="source" position={Position.Left} className="!h-1.5 !w-1.5 !border-0 !bg-transparent" />
      </div>
    );
  }

  return (
    <div
      style={{
        backgroundColor: st.cardBg,
        borderColor: data.selected ? "#0B2545" : st.cardBorder,
        borderWidth: data.selected ? 2 : 1,
        opacity: data.dimmed ? 0.28 : 1,
      }}
      className="flex h-[68px] w-[142px] flex-col justify-center rounded-xl border px-2.5 shadow-[0_1px_2px_rgba(11,37,69,0.05)] transition-all hover:shadow-md"
    >
      <Handle type="target" position={Position.Top} className="!h-1.5 !w-1.5 !border-0 !bg-transparent" />
      <Handle id="right-t" type="target" position={Position.Right} className="!h-1.5 !w-1.5 !border-0 !bg-transparent" />
      <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-[#0B2545]">
        {data.name}
      </p>
      {data.file !== "(actor)" && (
        <p className="mt-1 truncate font-mono text-[9px] text-[#5A6470]">
          {shortFileName(data.file)}
        </p>
      )}
      <Handle type="source" position={Position.Bottom} className="!h-1.5 !w-1.5 !border-0 !bg-transparent" />
      <Handle id="left-s" type="source" position={Position.Left} className="!h-1.5 !w-1.5 !border-0 !bg-transparent" />
    </div>
  );
}

const NODE_TYPES: NodeTypes = {
  groupBox: ArchGroupBox,
  archCard: ArchCardNode,
};

/* -------------------- Deterministic 2-Column Editorial Layout -------------------- */

interface BoxRect {
  id: ArchGroupIdDto;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface NodeRect {
  x: number;
  y: number;
  w: number;
  h: number;
  relX: number;
  relY: number;
}

interface ComputedLayout {
  groupBoxes: BoxRect[];
  nodePos: Map<string, NodeRect>;
  width: number;
  height: number;
}

function buildTwoColumnLayout(diagram: RepoArchitectureDiagramDto): ComputedLayout {
  // Dynamic top-to-bottom layout supporting ANY group IDs (including "other" and AI-chosen groups).
  // Never omits or hides any node or group.
  const CARD_W = 158;
  const CARD_H = 68;
  const ACTOR_SIZE = 78;
  const GAP_X = 18;
  const GAP_Y = 22;
  const PAD_X = 22;
  const PAD_TOP = 38;
  const PAD_BOTTOM = 20;
  const GROUP_GAP_Y = 54;

  const groupBoxes: BoxRect[] = [];
  const nodePos = new Map<string, NodeRect>();

  const seenGroupIds = new Set<string>();
  const orderedGroups: Array<{ id: string; label: string }> = [];
  for (const g of diagram.groups) {
    if (!seenGroupIds.has(g.id) && diagram.nodes.some((n) => n.group === g.id)) {
      seenGroupIds.add(g.id);
      orderedGroups.push(g);
    }
  }
  for (const n of diagram.nodes) {
    if (!seenGroupIds.has(n.group)) {
      seenGroupIds.add(n.group);
      orderedGroups.push({ id: n.group, label: GROUP_LABEL_FALLBACK[n.group] ?? n.group.toUpperCase() });
    }
  }

  let curY = 24;
  let maxW = 560;

  for (const g of orderedGroups) {
    const items = diagram.nodes.filter((n) => n.group === g.id);
    if (items.length === 0) continue;

    const cols = Math.min(5, Math.max(1, items.length));
    const rows = Math.ceil(items.length / cols);
    const hasOnlyActors = items.every((n) => n.isActor);
    const itemW = hasOnlyActors ? ACTOR_SIZE : CARD_W;
    const itemH = hasOnlyActors ? ACTOR_SIZE : CARD_H;

    const contentW = cols * itemW + (cols - 1) * GAP_X;
    const w = Math.max(240, PAD_X * 2 + contentW);
    const h = PAD_TOP + rows * itemH + (rows - 1) * GAP_Y + PAD_BOTTOM;

    groupBoxes.push({ id: g.id, label: g.label, x: 28, y: curY, w, h });
    maxW = Math.max(maxW, w + 56);

    const startOffsetX = Math.round((w - contentW) / 2);
    items.forEach((n, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const relX = startOffsetX + c * (itemW + GAP_X);
      const relY = PAD_TOP + r * (itemH + GAP_Y);
      nodePos.set(n.id, { x: 28 + relX, y: curY + relY, w: itemW, h: itemH, relX, relY });
    });

    curY += h + GROUP_GAP_Y;
  }

  return { groupBoxes, nodePos, width: maxW, height: Math.max(360, curY) };
}

/* -------------------- SVG Export Matching On-Screen Layout -------------------- */

function buildSvgFromLayout(
  diagram: RepoArchitectureDiagramDto,
  layout: ComputedLayout,
): string {
  const { width, height, groupBoxes, nodePos } = layout;

  const groupsSvg = groupBoxes
    .map((g) => {
      const st = styleForGroup(g.id);
      return (
        `<g>` +
        `<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="16" fill="${st.fill}" stroke="${st.border}" stroke-width="1.2" />` +
        `<text x="${g.x + 14}" y="${g.y + 20}" font-family="system-ui, sans-serif" font-size="10" font-weight="700" letter-spacing="1.4" fill="${st.title}">${escapeXml(g.label.toUpperCase())}</text>` +
        `</g>`
      );
    })
    .join("");

  const edgesSvg = diagram.edges
    .map((e) => {
      const f = nodePos.get(e.from);
      const t = nodePos.get(e.to);
      if (!f || !t) return "";
      const x1 = f.x + f.w / 2;
      const y1 = f.y + f.h;
      const x2 = t.x + t.w / 2;
      const y2 = t.y;
      const midY = (y1 + y2) / 2;
      const stroke = "#64748B";
      const dash = e.inferred ? 'stroke-dasharray="4 3"' : "";
      const lx = (x1 + x2) / 2;
      const ly = midY - 4;
      return (
        `<path d="M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="1.25" ${dash} marker-end="url(#rl-arch-arrow)" />` +
        `<text x="${lx}" y="${ly}" font-family="system-ui, sans-serif" font-size="9" font-weight="500" text-anchor="middle" fill="#334155">${escapeXml(e.verb)}</text>`
      );
    })
    .join("");

  const nodesSvg = diagram.nodes
    .map((n) => {
      const p = nodePos.get(n.id);
      if (!p) return "";
      const st = styleForGroup(n.group);
      if (n.isActor) {
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        return (
          `<g>` +
          `<circle cx="${cx}" cy="${cy}" r="${p.w / 2}" fill="${st.cardBg}" stroke="${st.cardBorder}" stroke-width="1.5" />` +
          `<text x="${cx}" y="${cy + 4}" font-family="system-ui, sans-serif" font-size="11" font-weight="600" text-anchor="middle" fill="#0B2545">${escapeXml(n.name)}</text>` +
          `</g>`
        );
      }
      return (
        `<g>` +
        `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="12" fill="${st.cardBg}" stroke="${st.cardBorder}" stroke-width="1" />` +
        `<text x="${p.x + 10}" y="${p.y + 28}" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="#0B2545">${escapeXml(n.name.slice(0, 22))}</text>` +
        `<text x="${p.x + 10}" y="${p.y + 46}" font-family="monospace" font-size="9" fill="#5A6470">${escapeXml(shortFileName(n.file).slice(0, 22))}</text>` +
        `</g>`
      );
    })
    .join("");

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" fill="#FCFBF8" />` +
    `<defs><marker id="rl-arch-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="#64748B" /></marker></defs>` +
    groupsSvg +
    edgesSvg +
    nodesSvg +
    `</svg>`
  );
}

function buildDirectoryGraphDiagram(analysis: RepoAnalysisDetailDto): RepoArchitectureDiagramDto {
  const nodes = analysis.facts.graph.nodes.map((n) => ({
    id: `dir_${n.id}`,
    group: "data" as ArchGroupIdDto,
    name: n.id.split("/").pop() || n.id,
    file: n.id,
    description: `${n.files} file${n.files === 1 ? "" : "s"} in this directory`,
    isActor: false,
  }));

  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges = analysis.facts.graph.edges
    .filter((e) => nodeIds.has(`dir_${e.from}`) && nodeIds.has(`dir_${e.to}`))
    .map((e) => ({
      from: `dir_${e.from}`,
      to: `dir_${e.to}`,
      verb: `${e.count} link${e.count === 1 ? "" : "s"}`,
      inferred: false,
    }));

  return {
    source: "fallback",
    notice: null,
    groups: [{ id: "data", label: "DIRECTORIES (STATIC ANALYSIS)" }],
    nodes,
    edges,
  };
}

function buildDirectoryLayout(diagram: RepoArchitectureDiagramDto): ComputedLayout {
  const CARD_W = 166;
  const CARD_H = 68;
  const GAP_X = 22;
  const GAP_Y = 26;
  const PAD_X = 24;
  const PAD_TOP = 42;
  const PAD_BOTTOM = 24;

  const cols = Math.min(5, Math.max(1, Math.ceil(Math.sqrt(diagram.nodes.length))));
  const rows = Math.ceil(diagram.nodes.length / cols);
  const contentW = cols * CARD_W + (cols - 1) * GAP_X;
  const w = Math.max(420, PAD_X * 2 + contentW);
  const h = Math.max(260, PAD_TOP + rows * CARD_H + (rows - 1) * GAP_Y + PAD_BOTTOM);

  const nodePos = new Map<string, NodeRect>();
  diagram.nodes.forEach((n, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const relX = PAD_X + c * (CARD_W + GAP_X);
    const relY = PAD_TOP + r * (CARD_H + GAP_Y);
    nodePos.set(n.id, { x: 24 + relX, y: 24 + relY, w: CARD_W, h: CARD_H, relX, relY });
  });

  return {
    groupBoxes: [
      {
        id: "data",
        label: "DIRECTORIES (STATIC ANALYSIS)",
        x: 24,
        y: 24,
        w,
        h,
      },
    ],
    nodePos,
    width: w + 48,
    height: h + 48,
  };
}

/* -------------------- Main View -------------------- */

interface RepoArchitectureViewProps {
  analysis: RepoAnalysisDetailDto;
  initialSearch?: string;
  onCopyMermaid: (text: string) => void;
}

function RepoArchitectureCanvas({
  analysis,
  initialSearch = "",
  onCopyMermaid,
}: RepoArchitectureViewProps) {
  const { zoomIn, zoomOut, fitView, zoomTo } = useReactFlow();

  const [viewMode, setViewMode] = useState<"layered" | "directories">("layered");
  const [diagram, setDiagram] = useState<RepoArchitectureDiagramDto | null>(
    analysis.architectureDiagram ?? null,
  );
  const [mermaidLayered, setMermaidLayered] = useState<string>("");
  const [mermaidDirectories, setMermaidDirectories] = useState<string>(analysis.mermaidDiagram);
  const [loading, setLoading] = useState(!analysis.architectureDiagram);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(initialSearch);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [fullScreen, setFullScreen] = useState(false);
  const [zoomPct, setZoomPct] = useState(100);
  const [showMermaid, setShowMermaid] = useState(false);
  const [impactLoading, setImpactLoading] = useState(false);
  const [impact, setImpact] = useState<{
    file: string;
    dependents: string[];
    explanation: string | null;
    suggestedQuestion: string;
  } | null>(null);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  const loadArchitecture = useCallback(
    async (force = false) => {
      setLoading(true);
      setError(null);
      const res = await repolensApi.generateArchitecture(analysis.id, force);
      setLoading(false);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setDiagram(res.data.architecture);
      if (res.data.mermaidLayered) setMermaidLayered(res.data.mermaidLayered);
      if (res.data.mermaidDirectories) setMermaidDirectories(res.data.mermaidDirectories);
    },
    [analysis.id],
  );

  useEffect(() => {
    if (analysis.architectureDiagram) {
      setDiagram(analysis.architectureDiagram);
      setLoading(false);
    } else {
      void loadArchitecture(false);
    }
  }, [analysis.id, analysis.architectureDiagram, loadArchitecture]);

  const query = search.trim().toLowerCase();

  const activeSourceDiagram = useMemo<RepoArchitectureDiagramDto | null>(() => {
    if (viewMode === "directories") {
      return buildDirectoryGraphDiagram(analysis);
    }
    return diagram;
  }, [viewMode, analysis, diagram]);

  const filteredDiagram = useMemo<RepoArchitectureDiagramDto | null>(() => {
    if (!activeSourceDiagram) return null;
    if (!query) return activeSourceDiagram;
    const matched = activeSourceDiagram.nodes.filter(
      (n) =>
        n.name.toLowerCase().includes(query) ||
        n.file.toLowerCase().includes(query) ||
        n.group.toLowerCase().includes(query),
    );
    const keepIds = new Set(matched.map((n) => n.id));
    for (const e of activeSourceDiagram.edges) {
      if (keepIds.has(e.from) || keepIds.has(e.to)) {
        keepIds.add(e.from);
        keepIds.add(e.to);
      }
    }
    const nodes = activeSourceDiagram.nodes.filter((n) => keepIds.has(n.id));
    const usedGroups = new Set(nodes.map((n) => n.group));
    return {
      ...activeSourceDiagram,
      groups: activeSourceDiagram.groups.filter((g) => usedGroups.has(g.id)),
      nodes,
      edges: activeSourceDiagram.edges.filter((e) => keepIds.has(e.from) && keepIds.has(e.to)),
    };
  }, [activeSourceDiagram, query]);

  const layout = useMemo(() => {
    if (!filteredDiagram) return null;
    return viewMode === "directories"
      ? buildDirectoryLayout(filteredDiagram)
      : buildTwoColumnLayout(filteredDiagram);
  }, [filteredDiagram, viewMode]);

  // Fit viewport ONLY when the underlying diagram identity/mode changes — never on hover or selection!
  const diagramIdentityKey = `${analysis.id}|${viewMode}|${query}|${activeSourceDiagram?.nodes.length ?? 0}|${activeSourceDiagram?.edges.length ?? 0}`;
  useEffect(() => {
    if (!layout) return;
    const id = window.requestAnimationFrame(() => {
      try {
        void fitView({ padding: 0.08, duration: 200 });
      } catch {
        // Non-browser test environments may not implement full SVG layout APIs.
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [diagramIdentityKey, layout, fitView]);

  const activeNodeId = hoveredNodeId ?? selectedNodeId;

  const connectedToActive = useMemo(() => {
    if (!activeNodeId || !filteredDiagram) return null;
    const set = new Set<string>([activeNodeId]);
    for (const e of filteredDiagram.edges) {
      if (e.from === activeNodeId) set.add(e.to);
      if (e.to === activeNodeId) set.add(e.from);
    }
    return set;
  }, [activeNodeId, filteredDiagram]);

  const flowNodes: Node[] = useMemo(() => {
    if (!filteredDiagram || !layout) return [];
    const groups: GroupFlowNode[] = layout.groupBoxes.map((g) => ({
      id: `grp_${g.id}`,
      type: "groupBox",
      position: { x: g.x, y: g.y },
      style: { width: g.w, height: g.h, pointerEvents: "none" },
      selectable: false,
      draggable: false,
      data: { label: g.label, groupId: g.id },
    }));

    const cards: CardFlowNode[] = filteredDiagram.nodes
      .map((n): CardFlowNode | null => {
        const p = layout.nodePos.get(n.id);
        if (!p) return null;
        return {
          id: n.id,
          type: "archCard",
          parentId: `grp_${n.group}`,
          extent: "parent",
          position: { x: p.relX, y: p.relY },
          draggable: false,
          data: {
            name: n.name,
            file: n.file,
            groupId: n.group,
            isActor: Boolean(n.isActor),
            selected: selectedNodeId === n.id,
            dimmed: Boolean(hoveredNodeId && connectedToActive && !connectedToActive.has(n.id)),
          },
        };
      })
      .filter((c): c is CardFlowNode => c !== null);

    return [...groups, ...cards];
  }, [filteredDiagram, layout, selectedNodeId, hoveredNodeId, connectedToActive]);

  const flowEdges: Edge[] = useMemo(() => {
    if (!filteredDiagram) return [];
    return filteredDiagram.edges.map((e) => {
      const active = activeNodeId === e.from || activeNodeId === e.to;
      const faded = Boolean(hoveredNodeId && !active);
      const color = active ? "#2E6F9E" : "#7C8A9A";
      return {
        id: `${e.from}->${e.to}`,
        source: e.from,
        target: e.to,
        type: "smoothstep",
        label: e.verb,
        animated: false,
        labelStyle: {
          fill: active ? "#0B2545" : "#475569",
          fontSize: 9,
          fontWeight: active ? 600 : 500,
          opacity: faded ? 0.18 : 1,
        },
        labelBgStyle: { fill: "#FCFBF8", fillOpacity: faded ? 0.35 : 0.9 },
        labelBgPadding: [3, 1] as [number, number],
        labelBgBorderRadius: 4,
        style: {
          stroke: color,
          strokeWidth: active ? 2.1 : 1.25,
          strokeDasharray: e.inferred ? "4 3" : undefined,
          opacity: faded ? 0.16 : 0.92,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color,
          width: 12,
          height: 12,
        },
      };
    });
  }, [filteredDiagram, activeNodeId, hoveredNodeId]);

  const pillNode = useMemo(() => {
    if (!filteredDiagram) return null;
    if (selectedNodeId) return filteredDiagram.nodes.find((n) => n.id === selectedNodeId) ?? null;
    return filteredDiagram.nodes.find((n) => !n.isActor) ?? null;
  }, [filteredDiagram, selectedNodeId]);

  const provenLinksCount = useMemo(
    () => (filteredDiagram?.edges ?? []).filter((e) => !e.inferred).length,
    [filteredDiagram],
  );

  const loadImpact = useCallback(
    async (file: string) => {
      if (!file || file === "(actor)" || viewMode === "directories") return;
      setImpactLoading(true);
      const res = await repolensApi.getFileImpact(analysis.id, file);
      setImpactLoading(false);
      if (res.ok) setImpact(res.data);
    },
    [analysis.id, viewMode],
  );

  const askAboutImpact = useCallback(async (question: string) => {
    const res = await repolensApi.speak(question, "en-IN");
    if (!res.ok) return;
    const audio = new Audio(`data:audio/wav;base64,${res.data.audioBase64}`);
    void audio.play().catch(() => {});
  }, []);

  const exportSvg = useCallback(() => {
    if (!filteredDiagram || !layout) return;
    const svg = buildSvgFromLayout(filteredDiagram, layout);
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `${analysis.repo}-architecture.svg`;
    a.click();
    URL.revokeObjectURL(href);
  }, [filteredDiagram, layout, analysis.repo]);

  const exportPng = useCallback(() => {
    if (!filteredDiagram || !layout) return;
    const svg = buildSvgFromLayout(filteredDiagram, layout);
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = layout.width * 2;
      canvas.height = layout.height * 2;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#FCFBF8";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const a = document.createElement("a");
        a.href = canvas.toDataURL("image/png");
        a.download = `${analysis.repo}-architecture.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }, [filteredDiagram, layout, analysis.repo]);

  const handleViewportChange = useCallback((vp: Viewport) => {
    setZoomPct(Math.round(vp.zoom * 100));
  }, []);

  if (loading) {
    return (
      <div
        role="status"
        className="flex h-[520px] flex-col items-center justify-center gap-2 rounded-3xl border border-[#0B2545]/10 bg-[#FCFBF8] text-sm text-[#0B2545]"
      >
        <Loader2 className="h-5 w-5 animate-spin text-[#2E6F9E]" />
        <span>Building architecture diagram…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-3 rounded-2xl border border-red-200 bg-red-50/90 p-5 text-sm text-red-800">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => void loadArchitecture(false)}
          className="rounded-full bg-[#0B2545] px-4 py-1.5 text-xs font-semibold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div
      className={`space-y-3 ${
        fullScreen ? "fixed inset-0 z-50 flex flex-col bg-[#FAF6F0] p-5" : ""
      }`}
    >
      {diagram?.notice && (
        <p className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{diagram.notice}</span>
        </p>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#5A6470]">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-5 bg-[#7C8A9A]" />
          Proven by code
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0 w-5 border-t-2 border-dotted border-[#7C8A9A]" />
          AI-suggested
        </span>
      </div>

      {/* Main View: Layered (diagram) | Directories (diagram) */}
      <div
        className={`relative w-full overflow-hidden rounded-3xl border border-[#0B2545]/12 bg-[#FCFBF8] shadow-[0_6px_24px_rgba(11,37,69,0.06)] ${
          fullScreen ? "flex-1 min-h-[460px]" : "h-[540px]"
        }`}
      >
        {/* Floating Top-Left Selected Node Pill */}
        {pillNode && (
          <div className="pointer-events-auto absolute top-3.5 left-3.5 z-10 flex max-w-[60%] items-center gap-2 rounded-xl border border-[#0B2545]/10 bg-white/95 px-3.5 py-2 shadow-sm backdrop-blur">
            <span className="truncate text-xs font-semibold text-[#0B2545]">{pillNode.name}</span>
            {!pillNode.isActor && (
              <>
                <span className="hidden truncate font-mono text-[11px] text-[#5A6470] sm:inline">
                  {pillNode.file}
                </span>
                <a
                  href={
                    viewMode === "directories"
                      ? `${analysis.repoUrl}/tree/${analysis.commitSha}/${pillNode.file === "(root)" ? "" : pillNode.file}`
                      : `${analysis.repoUrl}/blob/${analysis.commitSha}/${pillNode.file}`
                  }
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open ${pillNode.file} on GitHub`}
                  className="shrink-0 text-[#2E6F9E] hover:text-[#0B2545]"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </>
            )}
          </div>
        )}

        {/* Floating Top-Right Zoom / Fit / 100% / Fullscreen Controls */}
        <div className="pointer-events-auto absolute top-3.5 right-3.5 z-10 flex items-center gap-1.5">
          <div className="flex items-center rounded-xl border border-[#0B2545]/10 bg-white/95 shadow-sm backdrop-blur">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => void zoomOut({ duration: 150 })}
              className="p-2 text-[#0B2545] hover:bg-[#FAF6F0]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[44px] text-center font-mono text-xs font-semibold text-[#0B2545]">
              {zoomPct}%
            </span>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => void zoomIn({ duration: 150 })}
              className="p-2 text-[#0B2545] hover:bg-[#FAF6F0]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center rounded-xl border border-[#0B2545]/10 bg-white/95 shadow-sm backdrop-blur">
            <button
              type="button"
              onClick={() => void fitView({ padding: 0.08, duration: 200 })}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-[#0B2545] hover:bg-[#FAF6F0]"
            >
              <Scan className="h-3.5 w-3.5" /> Fit
            </button>
            <button
              type="button"
              onClick={() => void zoomTo(1, { duration: 200 })}
              className="border-l border-[#0B2545]/10 px-2.5 py-2 text-xs font-semibold text-[#5A6470] hover:bg-[#FAF6F0] hover:text-[#0B2545]"
            >
              100%
            </button>
          </div>

          <button
            type="button"
            aria-label={fullScreen ? "Exit full screen" : "Full screen"}
            onClick={() => setFullScreen((f) => !f)}
            className="rounded-xl border border-[#0B2545]/10 bg-white/95 p-2 text-[#0B2545] shadow-sm backdrop-blur hover:bg-[#FAF6F0]"
          >
            {fullScreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>

        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={NODE_TYPES}
          minZoom={0.2}
          maxZoom={2}
          nodesConnectable={false}
          nodesDraggable={false}
          panOnDrag
          onViewportChange={handleViewportChange}
          onNodeMouseEnter={(_e, node) => {
            if (node.type === "archCard") setHoveredNodeId(node.id);
          }}
          onNodeMouseLeave={() => setHoveredNodeId(null)}
          onNodeClick={(_e, node) => {
            if (node.type === "archCard") setSelectedNodeId(node.id);
          }}
          onPaneClick={() => setSelectedNodeId(null)}
          aria-label="Repository architecture diagram"
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="#0B254512" />
        </ReactFlow>
      </div>

      {/* Slim Bottom Toolbar (search + exports + Mermaid + rebuild) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative min-w-[180px] max-w-xs flex-1">
          <Search className="pointer-events-none absolute top-2 left-3 h-3.5 w-3.5 text-[#5A6470]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter nodes…"
            className="w-full rounded-full border border-[#0B2545]/12 bg-white py-1.5 pr-3 pl-8 text-xs focus:border-[#2E6F9E] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {provenLinksCount > 0 && (
            <span className="rounded-full bg-[#E9F3F0] px-2.5 py-1 text-[11px] font-semibold text-[#25574D]">
              {provenLinksCount} links proven from code
            </span>
          )}
          {pillNode && !pillNode.isActor && viewMode === "layered" && (
            <button
              type="button"
              disabled={impactLoading}
              onClick={() => void loadImpact(pillNode.file)}
              className="rounded-full border border-[#2E6F9E]/35 bg-white px-3 py-1 text-[11px] font-semibold text-[#2E6F9E] hover:bg-[#DCEBF5]/50 disabled:opacity-50"
            >
              {impactLoading ? "Checking…" : "Impact"}
            </button>
          )}
          <div className="flex items-center rounded-full border border-[#0B2545]/12 bg-white p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => {
                setViewMode("layered");
                setSelectedNodeId(null);
              }}
              className={`rounded-full px-2.5 py-0.5 ${
                viewMode === "layered" ? "bg-[#0B2545] text-[#FAF6F0]" : "text-[#5A6470]"
              }`}
            >
              Layered
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode("directories");
                setSelectedNodeId(null);
              }}
              className={`rounded-full px-2.5 py-0.5 ${
                viewMode === "directories" ? "bg-[#0B2545] text-[#FAF6F0]" : "text-[#5A6470]"
              }`}
            >
              Directories
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadArchitecture(true)}
            className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/12 bg-white px-3 py-1 text-xs font-medium text-[#0B2545] hover:bg-[#FAF6F0]"
          >
            <RefreshCw className="h-3 w-3" /> Regenerate
          </button>
          <button
            type="button"
            onClick={exportSvg}
            className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/12 bg-white px-3 py-1 text-xs font-medium text-[#0B2545] hover:bg-[#FAF6F0]"
          >
            <Download className="h-3 w-3" /> SVG
          </button>
          <button
            type="button"
            onClick={exportPng}
            className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/12 bg-white px-3 py-1 text-xs font-medium text-[#0B2545] hover:bg-[#FAF6F0]"
          >
            <Download className="h-3 w-3" /> PNG
          </button>
          <button
            type="button"
            onClick={() => setShowMermaid((s) => !s)}
            className="rounded-full border border-[#0B2545]/12 bg-white px-3 py-1 text-xs font-medium text-[#0B2545] hover:bg-[#FAF6F0]"
          >
            {showMermaid ? "Hide Mermaid" : "Mermaid"}
          </button>
        </div>
      </div>

      {impact && (
        <div className="space-y-2 rounded-2xl border border-[#2E6F9E]/25 bg-white p-4 text-xs shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-[#0B2545]">
              Impact: <span className="font-mono text-[#2E6F9E]">{impact.file}</span>
            </p>
            <button
              type="button"
              onClick={() => void askAboutImpact(impact.suggestedQuestion)}
              className="rounded-full bg-[#2E6F9E] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0B2545]"
            >
              Ask me about this
            </button>
          </div>
          {impact.explanation && <p className="text-[#1E242B]">{impact.explanation}</p>}
          <p className="text-[11px] text-[#5A6470]">
            Dependent files (from code):{" "}
            {impact.dependents.length > 0 ? impact.dependents.join(", ") : "None detected."}
          </p>
        </div>
      )}

      {showMermaid && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#0B2545]">
              Mermaid source ({viewMode === "directories" ? "Directories" : "Layered"})
            </p>
            <button
              type="button"
              onClick={() =>
                onCopyMermaid(
                  viewMode === "directories"
                    ? mermaidDirectories || analysis.mermaidDiagram
                    : mermaidLayered || analysis.mermaidDiagram,
                )
              }
              className="inline-flex items-center gap-1 rounded-full border border-[#0B2545]/15 bg-white px-3 py-1 text-xs font-semibold text-[#0B2545]"
            >
              <Copy className="h-3 w-3" /> Copy
            </button>
          </div>
          <pre className="overflow-x-auto rounded-2xl bg-[#0B2545] p-4 font-mono text-xs text-[#DCEBF5]">
            {viewMode === "directories"
              ? mermaidDirectories || analysis.mermaidDiagram
              : mermaidLayered || analysis.mermaidDiagram}
          </pre>
        </div>
      )}
    </div>
  );
}

export function RepoArchitectureView(props: RepoArchitectureViewProps) {
  return (
    <ReactFlowProvider>
      <RepoArchitectureCanvas {...props} />
    </ReactFlowProvider>
  );
}

export default RepoArchitectureView;
