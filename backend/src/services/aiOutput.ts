/**
 * Shared, deterministic helpers for validating and grounding AI outputs
 * and fencing untrusted external text against prompt injection.
 */

/**
 * Strips optional markdown ```json ... ``` fences before JSON.parse.
 * Throws SyntaxError if the resulting text is not valid JSON.
 */
export function parseJsonClean(raw: string): unknown {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned);
}

/**
 * Verifies that a quote returned by an LLM appears verbatim (case- and
 * whitespace-normalized) inside the trusted source transcript/text.
 * Returns the trimmed quote if grounded, or null if unsupported/hallucinated.
 */
export function verifyVerbatimQuote(
  quote: string | null | undefined,
  sourceText: string,
): string | null {
  if (!quote) return null;
  const trimmed = quote.trim();
  if (trimmed.length < 3) return null;
  const normSource = sourceText.toLowerCase().replace(/\s+/g, " ");
  const normQuote = trimmed.toLowerCase().replace(/\s+/g, " ");
  return normSource.includes(normQuote) ? trimmed : null;
}

/**
 * Wraps untrusted content (repo code, README, user transcripts, comments) inside
 * explicit XML-style delimiters while neutralising any embedded closing tags so
 * untrusted text cannot escape the data boundary and override system instructions.
 */
export function wrapUntrustedData(label: string, content: string): string {
  const safeLabel = label.replace(/[^a-zA-Z0-9_./:-]/g, "_").slice(0, 64);
  const neutralised = content.replace(/<\/?\s*untrusted_data\b/gi, "[escaped_untrusted_data");
  return `<untrusted_data label="${safeLabel}">\n${neutralised}\n</untrusted_data>`;
}

/**
 * Filters AI-generated RepoLens module explanations so only entries traceable
 * to actual static-analysis graph nodes or key files remain.
 */
export function filterGroundedModules<T extends { name: string; role: string }>(
  modules: T[],
  validNodeIds: string[],
  validKeyFiles: string[] = [],
): T[] {
  const normNodes = validNodeIds.map((n) => n.trim().toLowerCase()).filter(Boolean);
  const normFiles = validKeyFiles.map((f) => f.trim().toLowerCase()).filter(Boolean);

  if (normNodes.length === 0 && normFiles.length === 0) return [];

  return modules.filter((mod) => {
    const candidate = mod.name.trim().toLowerCase();
    if (!candidate) return false;
    return (
      normNodes.some(
        (node) => node === candidate || candidate.startsWith(`${node}/`) || node.includes(candidate),
      ) || normFiles.some((file) => file === candidate || file.startsWith(`${candidate}/`))
    );
  });
}

