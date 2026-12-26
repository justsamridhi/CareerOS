import { createHash } from "node:crypto";
import { env } from "../config/env.js";
import type { CareerRoleDoc } from "../models/CareerRole.js";
import { CareerRoleModel } from "../models/CareerRole.js";
import { postSarvamJson, SARVAM_EMBEDDINGS_ENDPOINT } from "./sarvamClient.js";

const EMBEDDING_TIMEOUT_MS = 15_000;

interface SarvamEmbeddingsResponse {
  data?: Array<{
    embedding?: number[];
    index?: number;
  }>;
}

export function buildRoleEmbeddingText(role: {
  title: string;
  description: string;
  responsibilities: string[];
  requiredSkills: string[];
}): string {
  return [
    role.title,
    role.description,
    role.responsibilities.join("; "),
    role.requiredSkills.join(", "),
  ]
    .join(" | ")
    .replace(/\s+/g, " ")
    .trim();
}

export function hashRoleContent(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 24);
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    magA += x * x;
    magB += y * y;
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (denom === 0) return 0;
  return Math.max(0, Math.min(1, dot / denom));
}

export async function fetchEmbeddings(inputs: string[]): Promise<number[][] | null> {
  if (inputs.length === 0) return null;

  const result = await postSarvamJson<SarvamEmbeddingsResponse>(
    SARVAM_EMBEDDINGS_ENDPOINT,
    {
      model: env.SARVAM_EMBEDDING_MODEL,
      input: inputs,
    },
    EMBEDDING_TIMEOUT_MS,
    1,
  );

  if (!result.ok) return null;

  const payload = result.data;
  if (!Array.isArray(payload.data) || payload.data.length !== inputs.length) return null;

  const sorted = [...payload.data].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const vectors = sorted.map((item) => item.embedding);
  if (vectors.some((v) => !Array.isArray(v) || v.length === 0)) return null;

  const expectedDim = vectors[0]!.length;
  if (vectors.some((v) => v!.length !== expectedDim)) return null;

  return vectors as number[][];
}

export async function embedCandidateQuery(queryText: string): Promise<number[] | null> {
  const trimmed = queryText.replace(/\s+/g, " ").trim();
  if (!trimmed) return null;
  const vectors = await fetchEmbeddings([`task: search result | query: ${trimmed}`]);
  return vectors?.[0] ?? null;
}

/**
 * Generates and caches missing/stale role embeddings in ONE batch request.
 * Never re-embeds unchanged roles. Returns null values gracefully on API failure.
 */
export async function ensureRoleEmbeddings(
  roles: CareerRoleDoc[],
): Promise<Map<string, number[]>> {
  const result = new Map<string, number[]>();
  const staleRoles: Array<{ role: CareerRoleDoc; text: string; hash: string }> = [];

  for (const role of roles) {
    const text = buildRoleEmbeddingText(role);
    const hash = hashRoleContent(text);
    const hasCached =
      Array.isArray(role.embedding) &&
      role.embedding.length > 0 &&
      role.embeddingModel === env.SARVAM_EMBEDDING_MODEL &&
      role.embeddingContentHash === hash;

    if (hasCached && role.embedding) {
      result.set(role.slug, role.embedding);
    } else {
      staleRoles.push({ role, text, hash });
    }
  }

  if (staleRoles.length === 0) return result;

  const formattedInputs = staleRoles.map((item) => `title: none | text: ${item.text}`);
  const vectors = await fetchEmbeddings(formattedInputs);
  if (!vectors) return result;

  await Promise.all(
    staleRoles.map(async (item, idx) => {
      const vec = vectors[idx];
      if (!vec) return;
      result.set(item.role.slug, vec);
      try {
        await CareerRoleModel.updateOne(
          { _id: item.role._id },
          {
            $set: {
              embedding: vec,
              embeddingModel: env.SARVAM_EMBEDDING_MODEL,
              embeddingContentHash: item.hash,
            },
          },
        ).exec();
      } catch {
        // Non-fatal cache write failure; matching still proceeds with in-memory vector.
      }
    }),
  );

  return result;
}

