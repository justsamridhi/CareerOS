/**
 * RepoLens Sarvam model smoke test.
 * Runs each model independently (one failure never skips the others):
 *   1. sarvam-prism (file importance)
 *   2. sarvam-prism (clarity / correctness)
 *   3. sarvam-translate:v1 (en-IN -> hi-IN)
 *   4. bulbul:v3 TTS (speaker: "priya", RepoLens only)
 *   5. saaras:v4 STT (fed with audio returned by bulbul:v3)
 *   6. sarvam-105b (chunk summary)
 *   7. sarvam-105b-conversations (interviewer follow-up)
 *
 * Never prints API keys, secrets, or raw audio payloads.
 *
 * Run locally:
 *   Set-Location E:\CareerOS\backend
 *   npx tsx src/scripts/testRepoLensModels.ts
 */
import { env } from "../config/env.js";
import {
  evaluateDefenceAnswer,
  scoreDefenceAnswerWithPrism,
  scoreFileImportanceWithPrism,
  summarizeChunkWithSarvam,
  synthesizeRepoSpeechBulbulV3,
  synthesizeRepoStoryWithSarvam,
  transcribeDefenceAnswer,
  translateRepoText,
} from "../modules/repolens/repolens.sarvam.js";
import { SARVAM_CHAT_ENDPOINT, postSarvamJson } from "../services/sarvamClient.js";

async function runCheck(label: string, fn: () => Promise<string>): Promise<void> {
  console.log(`\n▶ ${label}`);
  try {
    const result = await fn();
    console.log(`  ${result}`);
  } catch (err) {
    console.log(`  FAIL (exception: ${err instanceof Error ? err.message : "unknown"})`);
  }
}

async function main() {
  let ttsAudioBase64: string | null = null;

  await runCheck("1) sarvam-prism (file importance)", async () => {
    const score = await scoreFileImportanceWithPrism("owner/demo", [
      "README.md",
      "package.json",
      "src/server.ts",
      "src/routes/users.ts",
    ]);
    return score !== null ? `PASS (score=${score})` : "FAIL (null)";
  });

  await runCheck("2) sarvam-prism (clarity & correctness)", async () => {
    const res = await scoreDefenceAnswerWithPrism({
      question: "Why did you separate routes from models?",
      transcript:
        "Separating routes from models keeps request validation distinct from database schemas so each layer is easier to test.",
    });
    return res.clarityScore !== null || res.correctnessScore !== null
      ? `PASS (clarity=${res.clarityScore}, correctness=${res.correctnessScore})`
      : "FAIL (null)";
  });

  await runCheck("3) sarvam-translate:v1 (en-IN -> hi-IN)", async () => {
    const translated = await translateRepoText(
      "This repository provides a validated Express REST API backed by MongoDB.",
      "hi-IN",
    );
    return translated.translated && !translated.text.startsWith("This repository")
      ? "PASS"
      : "FAIL (unchanged)";
  });

  await runCheck("4) bulbul:v3 TTS (speaker: priya, RepoLens only)", async () => {
    const tts = await synthesizeRepoSpeechBulbulV3("Welcome to RepoLens.", "en-IN");
    if (!tts.ok) return `FAIL (${tts.code})`;
    ttsAudioBase64 = tts.audioBase64;
    return `PASS (audioBytes≈${Math.round((tts.audioBase64.length * 3) / 4)})`;
  });

  await runCheck("5) saaras:v4 STT (using bulbul:v3 output)", async () => {
    if (!ttsAudioBase64) return "SKIPPED (no audio from bulbul:v3)";
    const buffer = Buffer.from(ttsAudioBase64, "base64");
    const stt = await transcribeDefenceAnswer({
      buffer,
      fileName: "repolens-check.wav",
      mimeType: "audio/wav",
      languageCode: "en-IN",
    });
    return stt.ok ? `PASS (transcript="${stt.transcript}")` : `FAIL (${stt.code})`;
  });

  await runCheck("6) sarvam-105b (chunk summary)", async () => {
    const summary = await summarizeChunkWithSarvam(
      "src/routes#1",
      'export const router = express.Router();\nrouter.get("/health", (_, res) => res.json({ ok: true }));',
    );
    return summary ? `PASS (chars=${summary.length})` : "FAIL (null)";
  });

  await runCheck("6b) sarvam-105b (final repo story & 5 slides)", async () => {
    const res = await synthesizeRepoStoryWithSarvam({
      repoName: "owner/demo",
      description: "Tiny Express API health service",
      facts: {
        fileCount: 2,
        languages: [{ name: "TypeScript", files: 2 }],
        dependencies: ["express"],
        stack: ["Express"],
        routes: ["GET /health"],
        models: [],
        calls: [],
        flowChains: [],
        graph: { nodes: [{ id: "src", files: 2 }], edges: [] },
        keyFiles: ["src/server.ts"],
        approxTokens: 80,
        skipReport: {
          totalInTree: 2,
          selectedCount: 2,
          ignoredDir: 0,
          secret: 0,
          binary: 0,
          lockfile: 0,
          oversized: 0,
          nonCode: 0,
          overBudget: 0,
        },
      },
      folderSummaries: "Folder src: Express server exposing GET /health.",
    });
    return res.ok
      ? `PASS (slides=${res.story.slides.length}, questions=${res.story.questions.length})`
      : `FAIL (${res.code})`;
  });

  await runCheck("6c) sarvam-105b (defence answer verdict)", async () => {
    const res = await evaluateDefenceAnswer({
      summary: "Express REST API with a health endpoint.",
      question: "Why expose a /health endpoint?",
      transcript: "So hosting platforms can check whether the server is alive before sending traffic.",
      language: "English",
    });
    return res.ok ? `PASS (verdict=${res.verdict})` : `FAIL (${res.code})`;
  });

  await runCheck("7) sarvam-105b-conversations (interviewer follow-up)", async () => {
    const res = await postSarvamJson<{
      choices?: Array<{ message?: { content?: string | null } }>;
    }>(
      SARVAM_CHAT_ENDPOINT,
      {
        model: env.SARVAM_CONVERSATION_MODEL,
        max_tokens: 120,
        messages: [
          {
            role: "system",
            content: "You are a concise technical interviewer. Ask one short follow-up question.",
          },
          {
            role: "user",
            content: "I added a unique index on userId and commitSha to cache analyses.",
          },
        ],
      },
      20_000,
      0,
    );
    if (!res.ok) return `FAIL (${res.code})`;
    const text = res.data.choices?.[0]?.message?.content?.trim();
    return text ? `PASS (chars=${text.length})` : "FAIL (empty)";
  });
}

main().catch(() => {
  console.error("RepoLens model check crashed unexpectedly.");
  process.exit(1);
});
