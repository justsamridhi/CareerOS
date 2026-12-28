import { useEffect, useState } from "react";
import { ArrowLeft, BookOpen, History, Mic, Radio, Sparkles, Swords } from "lucide-react";
import { AiDebatePanel } from "./AiDebatePanel";
import { DebateArenaPanel } from "./DebateArenaPanel";
import { DictionaryPanel } from "./DictionaryPanel";
import { RehearsePanel } from "./RehearsePanel";
import { SpeakFlowCorePanel } from "./SpeakFlowCorePanel";

type SpeakFlowSection = "rehearse" | "debate" | "dictionary" | "history";
type RehearseView = "cards" | "situation" | "minute";
type DebateView = "cards" | "ai" | "live";

interface SpeakFlowShellProps {
  initialSection?: SpeakFlowSection;
}

/**
 * Restructured English-only SpeakFlow shell.
 * One side menu (horizontal on mobile): Rehearse, Debate, Dictionary, History.
 * No nested tabs, no language selectors. Existing AI Companion & backend data remain untouched.
 */
export function SpeakFlowShell({ initialSection = "rehearse" }: SpeakFlowShellProps) {
  const [section, setSection] = useState<SpeakFlowSection>(initialSection);
  const [rehearseView, setRehearseView] = useState<RehearseView>("cards");
  const [debateView, setDebateView] = useState<DebateView>("cards");

  useEffect(() => {
    setSection(initialSection);
    setRehearseView("cards");
    setDebateView("cards");
  }, [initialSection]);

  const selectSection = (next: SpeakFlowSection) => {
    setSection(next);
    setRehearseView("cards");
    setDebateView("cards");
  };

  return (
    <div className="grid gap-5 md:grid-cols-[190px_1fr] md:gap-6">
      {/* One side menu (horizontal scroll on mobile, vertical on desktop) */}
      <nav
        role="tablist"
        aria-label="SpeakFlow sections"
        className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0"
      >
        {(
          [
            { id: "rehearse", label: "Rehearse", icon: Mic },
            { id: "debate", label: "Debate", icon: Swords },
            { id: "dictionary", label: "Dictionary", icon: BookOpen },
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
              onClick={() => selectSection(item.id)}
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

      <div className="min-w-0 space-y-4">
        {/* REHEARSE */}
        {section === "rehearse" && rehearseView === "cards" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setRehearseView("situation")}
              className="careeros-glass-card group flex flex-col justify-between rounded-2xl p-6 text-left transition-all hover:-translate-y-0.5 hover:border-[#2E6F9E]/50 focus-visible:ring-2 focus-visible:ring-[#2E6F9E] focus-visible:outline-none"
            >
              <div>
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#2E6F9E]/20 bg-white/80 text-[#2E6F9E] group-hover:bg-[#0B2545] group-hover:text-[#FAF6F0]">
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-base font-semibold text-[#0B2545]">
                  Prepare for a situation
                </h2>
                <p className="mt-1 text-sm text-[#45515E]">
                  Build a brief and rehearse a real conversation with pushback.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setRehearseView("minute")}
              className="careeros-glass-card group flex flex-col justify-between rounded-2xl p-6 text-left transition-all hover:-translate-y-0.5 hover:border-[#2E6F9E]/50 focus-visible:ring-2 focus-visible:ring-[#2E6F9E] focus-visible:outline-none"
            >
              <div>
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#2E6F9E]/20 bg-white/80 text-[#2E6F9E] group-hover:bg-[#0B2545] group-hover:text-[#FAF6F0]">
                  <Mic className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-base font-semibold text-[#0B2545]">
                  Speak for a minute
                </h2>
                <p className="mt-1 text-sm text-[#45515E]">
                  Record up to 60 seconds and get quoted coaching feedback.
                </p>
              </div>
            </button>
          </div>
        )}

        {section === "rehearse" && rehearseView === "situation" && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setRehearseView("cards")}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/12 bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-[#0B2545] hover:border-[#2E6F9E]/40"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>
            <RehearsePanel language="en-IN" />
          </div>
        )}

        {section === "rehearse" && rehearseView === "minute" && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setRehearseView("cards")}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/12 bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-[#0B2545] hover:border-[#2E6F9E]/40"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>
            <SpeakFlowCorePanel initialMode="practice" hideSubNav />
          </div>
        )}

        {/* DEBATE */}
        {section === "debate" && debateView === "cards" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setDebateView("ai")}
              className="careeros-glass-card group flex flex-col justify-between rounded-2xl p-6 text-left transition-all hover:-translate-y-0.5 hover:border-[#2E6F9E]/50 focus-visible:ring-2 focus-visible:ring-[#2E6F9E] focus-visible:outline-none"
            >
              <div>
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#2E6F9E]/20 bg-white/80 text-[#2E6F9E] group-hover:bg-[#0B2545] group-hover:text-[#FAF6F0]">
                  <Swords className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-base font-semibold text-[#0B2545]">
                  Debate the AI
                </h2>
                <p className="mt-1 text-sm text-[#45515E]">
                  Practise 3 sharp turns against an opponent on the opposite side.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setDebateView("live")}
              className="careeros-glass-card group flex flex-col justify-between rounded-2xl p-6 text-left transition-all hover:-translate-y-0.5 hover:border-[#2E6F9E]/50 focus-visible:ring-2 focus-visible:ring-[#2E6F9E] focus-visible:outline-none"
            >
              <div>
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#2E6F9E]/20 bg-white/80 text-[#2E6F9E] group-hover:bg-[#0B2545] group-hover:text-[#FAF6F0]">
                  <Radio className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-base font-semibold text-[#0B2545]">
                  Live Rooms
                </h2>
                <p className="mt-1 text-sm text-[#45515E]">
                  Join or host structured live debate sessions with other learners.
                </p>
              </div>
            </button>
          </div>
        )}

        {section === "debate" && debateView === "ai" && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setDebateView("cards")}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/12 bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-[#0B2545] hover:border-[#2E6F9E]/40"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>
            <AiDebatePanel language="en-IN" />
          </div>
        )}

        {section === "debate" && debateView === "live" && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setDebateView("cards")}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0B2545]/12 bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-[#0B2545] hover:border-[#2E6F9E]/40"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>
            <DebateArenaPanel />
          </div>
        )}

        {/* DICTIONARY */}
        {section === "dictionary" && <DictionaryPanel />}

        {/* HISTORY */}
        {section === "history" && (
          <SpeakFlowCorePanel initialMode="history" hideSubNav />
        )}
      </div>
    </div>
  );
}
