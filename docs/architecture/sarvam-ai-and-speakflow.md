# Sarvam AI & SpeakFlow Architecture (Planned)

> **Status:** Architecture specification only. SpeakFlow and direct Sarvam API calls are **not** implemented during the onboarding refinement task.

## 1. Sarvam Token Factory (Configurable LLM Layer)

All LLM calls will live exclusively on the Express backend (`backend/src/integrations/sarvam/`) using `SARVAM_API_KEY` from `backend/.env` — never exposed to `frontend/`.

- **Recommended endpoint:** `POST /v2/chat/completions`
- **Configurable model catalogue** (selected via env/config, never hardcoded inside individual feature modules):
  - `sarvam-105b` (complex reasoning, evaluation, explanations, career recommendations)
  - `sarvam-105b-conversations` (real-time dialogue, workplace roleplay, debate personas, mock interviews)
  - Open-weight Token Factory candidates (evaluated against latency/cost/quality): GLM, Gemma, DeepSeek, Kimi, Qwen

### Planned Feature Mapping
- Career recommendations & realistic job description generation
- Job Simulator assignment generation & rubric-based evaluation
- Workplace roleplay & Debate Arena personas
- Interview simulations & RepoLens repository explanations

---

## 2. SpeakFlow Multilingual Architecture

### Voice Output Languages (11 Indian Language Options — `bulbul:v4-flash`)
1. Hindi
2. Bengali
3. Gujarati
4. Kannada
5. Malayalam
6. Marathi
7. Odia
8. Punjabi
9. Tamil
10. Telugu
11. Indian English

### Speech Recognition (`saaras:v4`)
- Supports automatic language detection and **additional Indian languages beyond the 11 TTS voice-generation languages**.
- **Design rule:** Never assume STT and TTS have identical language coverage. Check capability flags per language before enabling voice playback.
- Supports natural code-mixed speech (e.g., Hinglish) and language-aware transcripts.

### Planned SpeakFlow Capabilities
- Preferred language or automatic language detection
- Conversational AI responses & random debate topic generation
- Debate Arena personas, interview & presentation practice
- Grammar, vocabulary, sentence structure, clarity, filler-word, and pace feedback in the user's selected language

### Fair Evaluation Principles
- Do **not** treat regional accents as grammatical errors.
- Do **not** penalise users for speaking a regional language or code-switching naturally.
- Separate **grammar**, **vocabulary**, **fluency**, and **pronunciation** feedback clearly.
- Explain mistakes respectfully with corrected examples.
- Do **not** claim pronunciation assessment unless the audio-analysis pipeline genuinely measures phoneme/acoustic features.

