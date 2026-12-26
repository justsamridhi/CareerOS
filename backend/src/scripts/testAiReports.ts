/**
 * Makes one real sarvam-105b call each for:
 * 1. SpeakFlow Core speaking report
 * 2. Soft Skills evaluation report
 * 3. Debate Arena evaluation report
 *
 * Logs status, error body, finish_reason and validation issues via backend warnings.
 * Never prints API keys or raw user transcript text.
 *
 * Run locally:
 *   Set-Location E:\CareerOS\backend
 *   npx tsx src/scripts/testAiReports.ts
 */
import "../config/env.js";
import { generatePracticeFeedback } from "../modules/speakflow/core/speakFlowCore.sarvam.js";
import { evaluateDebateSpeaker } from "../modules/speakflow/debate/debate.ai.service.js";
import { DEFAULT_SOFT_SKILL_SCENARIOS } from "../modules/speakflow/soft-skills/scenarios/scenario.data.js";
import { evaluateSoftSkillSession } from "../modules/speakflow/soft-skills/speakflowSarvam.service.js";

async function main() {
  console.log("1) Testing SpeakFlow Core speaking report (sarvam-105b)...");
  const speaking = await generatePracticeFeedback({
    transcript:
      "I solved a slow API endpoint by adding a database index on user email and checking query plans.",
    language: "en-IN",
    purpose: "interview",
    topic: "Tell me about a technical problem you solved.",
  });
  console.log("   Result:", speaking.ok ? "PASS" : `FAIL (${speaking.code})`);

  console.log("2) Testing Soft Skills evaluation report (sarvam-105b)...");
  const scenario = DEFAULT_SOFT_SKILL_SCENARIOS[0]!;
  const softSkill = await evaluateSoftSkillSession({
    scenario: {
      ...scenario,
      active: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    transcriptLines: [
      { role: "assistant", content: "What is your plan for the delayed sprint?" },
      {
        role: "user",
        content:
          "Let us cut two low-impact items, keep the core release date, and update stakeholders today.",
      },
    ],
    fillerWordCount: 0,
    wordsPerMinute: null,
  });
  console.log("   Result:", softSkill.ok ? "PASS" : `FAIL (${softSkill.code})`);

  console.log("3) Testing Debate Arena evaluation report (sarvam-105b)...");
  const debate = await evaluateDebateSpeaker({
    motion: "Should AI-generated code require human review before production?",
    language: "en-IN",
    fullDebateContext:
      "Human review catches subtle security risks and preserves team understanding of production systems.",
    speaker: {
      userId: null,
      seatSlot: "against-1",
      team: "against",
      speakerName: "Test Speaker",
      transcript:
        "Human review catches subtle security risks and preserves team understanding of production systems.",
      totalDurationSeconds: 12,
    },
  });
  console.log(
    "   Result:",
    debate.ok ? `PASS (weightedTotal=${debate.evaluation.totalScore}/100)` : "FAIL",
  );
}

main().catch(() => {
  console.error("Report smoke test failed unexpectedly.");
  process.exit(1);
});

