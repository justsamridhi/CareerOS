import { useCallback, useEffect, useState } from "react";
import { Globe2, History, Loader2, Mic, RefreshCw, Swords } from "lucide-react";
import {
  languageApi,
  type SupportedLanguageCode,
} from "../../services/languageApi";
import { AiDebatePanel } from "./AiDebatePanel";
import { DebateArenaPanel } from "./DebateArenaPanel";
import { RehearsePanel } from "./RehearsePanel";
import { SpeakFlowCorePanel } from "./SpeakFlowCorePanel";
import { VocabularyPanel } from "./VocabularyPanel";

type SpeakFlowSection = "rehearse" | "debate" | "history";
type RehearseTool = "rehearse" | "vocabulary";
type DebateTool = "ai" | "live";

/**
 * Only tested languages with verified STT (saaras:v4), conversation (sarvam-105b-conversations),
 * and TTS (bulbul:v4-flash) personas are enabled.
 */
const TESTED_LANGUAGES: Array<{ code: SupportedLanguageCode; label: string; native: string }> = [
  { code: "en-IN", label: "English", native: "English" },
  { code: "hi-IN", label: "Hindi", native: "हिन्दी" },
];

interface SpeakFlowShellProps {
  initialSection?: SpeakFlowSection;
}

export function SpeakFlowShell({ initialSection = "rehearse" }: SpeakFlowShellProps) {
  const [section, setSection] = useState<SpeakFlowSection>(initialSection);
  const [rehearseTool, setRehearseTool] = useState<RehearseTool>("rehearse");
  const [debateTool, setDebateTool] = useState<DebateTool>("ai");

  // Single saved practice language used across SpeakFlow
  const [language, setLanguage] = useState<SupportedLanguageCode | null>(null);
  const [langLoading, setLangLoading] = useState(true);
  const [langError, setLangError] = useState<string | null>(null);
  const [changingLang, setChangingLang] = useState(false);
  const [savingLang, setSavingLang] = useState(false);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const loadLanguage = useCallback(async () => {
    setLangLoading(true);
    setLangError(null);
    const res = await languageApi.getPreferences();
    setLangLoading(false);
    if (!res.ok) {
      // Allow choosing a language even if initial fetch fails
      setLangError(res.message);
      setLanguage("en-IN");
      return;
    }
    const saved = res.data?.preferences?.preferredPracticeLanguage;
    const isTested = TESTED_LANGUAGES.some((l) => l.code === saved);
    setLanguage(isTested ? saved : "en-IN");
  }, []);

  useEffect(() => {
    void loadLanguage();
  }, [loadLanguage]);

  const selectLanguage = async (code: SupportedLanguageCode) => {
    if (savingLang) return;
    setSavingLang(true);
    setLangError(null);
    const res = await languageApi.updatePreferences({
      preferredPracticeLanguage: code,
    });
    setSavingLang(false);
    if (!res.ok) {
      setLangError(res.message);
      return;
    }
    setLanguage(code);
    setChangingLang(false);
  };

  const activeLangMeta =
    TESTED_LANGUAGES.find((l) => l.code === language) ?? TESTED_LANGUAGES[0]!;

  // Ask for a language first only while loading or explicitly changing
  if (langLoading) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-3xl border border-[#2E6F9E]/20 bg-white/85 p-6 text-sm text-[#5A6470]"
      >
        <Loader2 className="h-4 w-4 animate-spin text-[#2E6F9E]" aria-hidden="true" />
        <span>Loading your SpeakFlow language…</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact top language bar with Change option */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2E6F9E]/20 bg-white/85 px-4 py-3 shadow-sm sm:px-5">
        <div className="flex items-center gap-2 text-xs text-[#0B2545]">
          <Globe2 className="h-4 w-4 text-[#2E6F9E]" aria-hidden="true" />
          <span className="text-[#5A6470]">Practice language:</span>
          <strong className="font-semibold">
            {activeLangMeta.label} ({activeLangMeta.native})
          </strong>
        </div>

        <button
          type="button"
          onClick={() => setChangingLang((prev) => !prev)}
          className="rounded-full border border-[#0B2545]/15 bg-[#FAF6F0] px-3.5 py-1 text-xs font-semibold text-[#0B2545] hover:border-[#2E6F9E]/40"
        >
          {changingLang ? "Close" : "Change"}
        </button>

        {changingLang && (
          <div className="flex w-full flex-wrap items-center gap-2 border-t border-[#0B2545]/10 pt-3">
            {TESTED_LANGUAGES.map((item) => (
              <button
                key={item.code}
                type="button"
                disabled={savingLang}
                onClick={() => void selectLanguage(item.code)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                  language === item.code
                    ? "bg-[#0B2545] text-[#FAF6F0]"
                    : "border border-[#0B2545]/15 bg-white text-[#45515E] hover:border-[#2E6F9E]/40"
                }`}
              >
                {savingLang && language !== item.code && (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                )}
                <span>
                  {item.label} · {item.native}
                </span>
              </button>
            ))}
          </div>
        )}

        {langError && (
          <div
            role="alert"
            className="flex w-full items-center justify-between gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-800"
          >
            <span>{langError}</span>
            <button
              type="button"
              onClick={() => void loadLanguage()}
              className="inline-flex items-center gap-1 font-semibold underline"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          </div>
        )}
      </div>

      {/* Main layout: vertical menu on desktop, horizontal row on mobile */}
      <div className="grid gap-5 md:grid-cols-[190px_1fr] md:gap-6">
        <nav
          role="tablist"
          aria-label="SpeakFlow sections"
          className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0"
        >
          {(
            [
              { id: "rehearse", label: "Rehearse", icon: Mic },
              { id: "debate", label: "Debate", icon: Swords },
              { id: "history", label: "History", icon: History },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSection(item.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-2xl px-4 py-2.5 text-left text-xs font-semibold transition-colors md:w-full ${
                  active
                    ? "bg-[#0B2545] text-[#FAF6F0] shadow-sm"
                    : "border border-[#0B2545]/10 bg-white/80 text-[#45515E] hover:border-[#2E6F9E]/40 hover:text-[#0B2545]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-5">
          {section === "rehearse" && (
            <>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: "rehearse", label: "Rehearse" },
                    { id: "vocabulary", label: "Vocabulary" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={rehearseTool === item.id}
                    onClick={() => setRehearseTool(item.id)}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                      rehearseTool === item.id
                        ? "bg-[#2E6F9E] text-white"
                        : "border border-[#0B2545]/12 bg-white/80 text-[#45515E] hover:border-[#2E6F9E]/40"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {rehearseTool === "rehearse" && (
                <RehearsePanel language={language ?? "en-IN"} />
              )}
              {rehearseTool === "vocabulary" && <VocabularyPanel />}
            </>
          )}

          {section === "debate" && (
            <>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  role="tab"
                  aria-selected={debateTool === "ai"}
                  onClick={() => setDebateTool("ai")}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                    debateTool === "ai"
                      ? "bg-[#2E6F9E] text-white"
                      : "border border-[#0B2545]/12 bg-white/80 text-[#45515E] hover:border-[#2E6F9E]/40"
                  }`}
                >
                  AI Debate
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={debateTool === "live"}
                  onClick={() => setDebateTool("live")}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                    debateTool === "live"
                      ? "bg-[#2E6F9E] text-white"
                      : "border border-[#0B2545]/12 bg-white/80 text-[#45515E] hover:border-[#2E6F9E]/40"
                  }`}
                >
                  Live Rooms
                </button>
              </div>

              {debateTool === "ai" && <AiDebatePanel language={language ?? "en-IN"} />}
              {debateTool === "live" && <DebateArenaPanel />}
            </>
          )}

          {section === "history" && <SpeakFlowCorePanel initialMode="history" />}
        </div>
      </div>
    </div>
  );
}
