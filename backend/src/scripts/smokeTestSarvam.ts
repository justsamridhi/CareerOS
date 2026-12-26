import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env.js";
import { postSarvamJson, SARVAM_CHAT_ENDPOINT } from "../services/sarvamClient.js";
import { parseDocumentWithSarvam } from "../services/sarvamDocAi.js";
import { cosineSimilarity, fetchEmbeddings } from "../services/sarvamEmbeddings.js";

interface ChatResponse {
  choices?: Array<{ message?: { content?: string | null } }>;
}

async function run(): Promise<void> {
  if (!env.SARVAM_API_KEY?.trim()) {
    console.error("SARVAM_API_KEY is missing in backend/.env.");
    process.exit(1);
  }

  console.log(`1) Testing Chat Completions (${env.SARVAM_MODEL})...`);
  const chatRes = await postSarvamJson<ChatResponse>(
    SARVAM_CHAT_ENDPOINT,
    {
      model: env.SARVAM_MODEL,
      reasoning_effort: "low",
      max_tokens: 3000,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "smoke_check",
          schema: {
            type: "object",
            properties: {
              ok: { type: "boolean" },
              note: { type: "string" },
            },
            required: ["ok", "note"],
            additionalProperties: false,
          },
        },
      },
      messages: [
        { role: "system", content: "Return JSON matching the schema only." },
        { role: "user", content: 'Set ok to true and note to "CareerOS chat check passed".' },
      ],
    },
    30_000,
    0,
  );

  if (!chatRes.ok) {
    console.error(`   FAIL: ${chatRes.code} (HTTP ${chatRes.status ?? "n/a"})`);
    process.exit(1);
  }
  const chatContent = chatRes.data.choices?.[0]?.message?.content?.trim();
  console.log(`   PASS: ${chatContent}`);

  console.log(`2) Testing Embeddings (${env.SARVAM_EMBEDDING_MODEL})...`);
  const vectors = await fetchEmbeddings([
    "task: search result | query: TypeScript React frontend developer",
    "title: none | text: Software Engineer | Build web UIs with React and TypeScript",
    "title: none | text: Registered Nurse | Direct patient care in hospital wards",
  ]);
  if (!vectors || vectors.length !== 3) {
    console.error("   FAIL: Embeddings request returned invalid or missing vectors.");
    process.exit(1);
  }
  const simMatch = cosineSimilarity(vectors[0]!, vectors[1]!);
  const simUnrelated = cosineSimilarity(vectors[0]!, vectors[2]!);
  console.log(
    `   PASS: dim=${vectors[0]!.length}, relatedSim=${simMatch.toFixed(3)}, unrelatedSim=${simUnrelated.toFixed(3)}`,
  );

  // Document AI is strictly opt-in using an explicit non-private test file path.
  const docFlagIdx = process.argv.indexOf("--doc-ai");
  if (docFlagIdx !== -1) {
    const filePath = process.argv[docFlagIdx + 1];
    if (!filePath) {
      console.error("Usage: npx tsx src/scripts/smokeTestSarvam.ts --doc-ai <path-to-test.pdf>");
      process.exit(1);
    }
    console.log("3) Testing Document AI (opt-in test document)...");
    const buf = await readFile(filePath);
    const parsed = await parseDocumentWithSarvam({
      buffer: buf,
      fileName: path.basename(filePath),
      mimeType: "application/pdf",
    });
    if (!parsed.ok) {
      console.error(`   FAIL: ${parsed.code} (jobId=${parsed.jobId ?? "none"})`);
      process.exit(1);
    }
    console.log(
      `   PASS: jobId=${parsed.jobId}, status=${parsed.status}, extractedChars=${parsed.extractedText.length}`,
    );
  } else {
    console.log("3) Document AI skipped (opt in with --doc-ai <path-to-test.pdf>).");
  }
}

void run();

