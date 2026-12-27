import "dotenv/config";
import { getCompanionLanguageMatrix } from "../modules/companion/companion.config.js";
import {
  synthesizeCompanionSpeech,
  transcribeCompanionVoice,
} from "../modules/companion/companion.service.js";
import { callSarvamConversation } from "../services/sarvamClient.js";

/**
 * Real end-to-end Sarvam pipeline verification for all 11 Companion languages.
 * Never prints API keys or raw audio.
 * Run: npx tsx src/scripts/verifyCompanionLanguages.ts
 */
const SAMPLE_PROMPTS: Record<string, string> = {
  "en-IN": "Hello, let us practise your interview introduction.",
  "hi-IN": "नमस्ते, आइए आपके इंटरव्यू परिचय का अभ्यास करें।",
  "bn-IN": "নমস্কার, চলুন আপনার ইন্টারভিউ পরিচয়ের অনুশীলন করি।",
  "gu-IN": "નમસ્તે, ચાલો તમારા ઇન્ટરવ્યુ પરિચયનો અભ્યાસ કરીએ.",
  "kn-IN": "ನಮಸ್ಕಾರ, ನಿಮ್ಮ ಸಂದರ್ಶನ ಪರಿಚಯವನ್ನು ಅಭ್ಯಾಸ ಮಾಡೋಣ.",
  "ml-IN": "നമസ്കാരം, നിങ്ങളുടെ അഭിമുഖ പരിചയം പരിശീലിക്കാം.",
  "mr-IN": "नमस्कार, चला तुमच्या मुलाखतीच्या परिचयाचा सराव करूया.",
  "od-IN": "ନମସ୍କାର, ଚାଲନ୍ତୁ ଆପଣଙ୍କ ସାକ୍ଷାତକାର ପରିଚୟର ଅଭ୍ୟାସ କରିବା।",
  "pa-IN": "ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਆਓ ਤੁਹਾਡੇ ਇੰਟਰਵਿਊ ਜਾਣ-ਪਛਾਣ ਦਾ ਅਭਿਆਸ ਕਰੀਏ।",
  "ta-IN": "வணக்கம், உங்கள் நேர்காணல் அறிமுகத்தைப் பயிற்சி செய்வோம்.",
  "te-IN": "నమస్కారం, మీ ఇంటర్వ్యూ పరిచయాన్ని సాధన చేద్దాం.",
};

async function main() {
  const languages = getCompanionLanguageMatrix();
  console.log(`Testing ${languages.length} Companion languages against live Sarvam APIs...\n`);

  for (const lang of languages) {
    const prompt = SAMPLE_PROMPTS[lang.code] ?? SAMPLE_PROMPTS["en-IN"]!;
    const ttsRes = await synthesizeCompanionSpeech({
      text: prompt,
      languageCode: lang.code,
    });

    if (!ttsRes.ok) {
      console.log(`[${lang.code}] ${lang.displayName}: TTS FAIL (${ttsRes.code})`);
      continue;
    }

    const audioBuffer = Buffer.from(ttsRes.audioBase64, "base64");
    const sttRes = await transcribeCompanionVoice({
      buffer: audioBuffer,
      fileName: `check-${lang.code}.wav`,
      mimeType: "audio/wav",
      languageCode: lang.code,
    });

    const convRes = await callSarvamConversation({
      label: `verify-${lang.code}`,
      messages: [
        {
          role: "system",
          content: `Respond concisely in ${lang.displayName} (${lang.code}) only.`,
        },
        { role: "user", content: prompt },
      ],
      maxTokens: 120,
    });

    console.log(
      `[${lang.code}] ${lang.displayName} | TTS: PASS (${ttsRes.voiceSource}, ${audioBuffer.length}B) | STT: ${sttRes.ok ? "PASS" : `FAIL(${sttRes.code})`} | Conv: ${convRes.ok ? "PASS" : `FAIL(${convRes.code})`}`,
    );
  }
}

void main();

