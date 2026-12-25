import { Link } from "react-router";
import { ArrowRight, Mic } from "lucide-react";
import { PLANNED_SPEAKFLOW_LANGUAGES } from "../../services/profileAiProvider";

const CAPABILITIES = [
  "Interview practice",
  "Career discussions",
  "Debate & random topics",
  "Grammar & vocabulary",
  "Clarity & pace feedback",
  "Code-mixed speech",
] as const;

export function VoiceCompanionPanel() {
  return (
    <section
      aria-label="CareerOS Voice Companion"
      className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#071930] via-[#0B2545] to-[#1D4E78] p-7 text-[#FAF6F0] shadow-[0_24px_60px_-28px_rgba(11,37,69,0.5)] transition-shadow duration-300 hover:shadow-[0_28px_68px_-24px_rgba(46,111,158,0.55)] sm:p-9"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
        style={{ background: "radial-gradient(circle, #8BBAD9, transparent 70%)" }}
      />

      <div className="relative z-10 grid gap-8 lg:grid-cols-[1.3fr_1fr] lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-[#DCEBF5] uppercase">
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CareerOS Voice Companion · Coming soon</span>
          </div>

          <h2
            className="mt-4 text-3xl leading-tight font-medium tracking-tight sm:text-4xl"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            Your voice. Your language. Your growth.
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#DCEBF5]/85 sm:text-base">
            Practise interviews, explore ideas and improve your communication through natural AI
            conversations.
          </p>

          <div className="mt-5 flex flex-wrap gap-1.5">
            {CAPABILITIES.map((cap) => (
              <span
                key={cap}
                className="rounded-full border border-white/12 bg-white/8 px-3 py-1 text-[11px] font-medium text-[#DCEBF5]"
              >
                {cap}
              </span>
            ))}
          </div>

          <div className="mt-7">
            <Link
              to="/workspace?tab=speakflow"
              className="inline-flex items-center gap-2 rounded-full bg-[#FAF6F0] px-6 py-2.5 text-sm font-semibold text-[#0B2545] transition-all hover:-translate-y-0.5 hover:bg-[#DCEBF5]"
            >
              <span>Open SpeakFlow preview</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-white/12 bg-white/6 p-5 backdrop-blur-xs">
          {/* Calm static waveform motif (explicitly does not imply active recording) */}
          <div className="flex h-12 items-center justify-center gap-1.5" aria-hidden="true">
            {[12, 22, 34, 18, 42, 30, 16, 36, 24, 14, 28, 16].map((height, idx) => (
              <span
                key={idx}
                className="w-1 rounded-full bg-gradient-to-t from-[#2E6F9E] to-[#8BBAD9]"
                style={{ height: `${height}px` }}
              />
            ))}
          </div>
          <p className="mt-4 text-[11px] font-semibold tracking-wider text-[#DCEBF5]/75 uppercase">
            11 Planned Indian Languages
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {PLANNED_SPEAKFLOW_LANGUAGES.map((lang) => (
              <span
                key={lang}
                className="rounded-full border border-white/12 bg-white/8 px-2.5 py-0.5 text-[11px] text-[#DCEBF5]"
              >
                {lang}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

