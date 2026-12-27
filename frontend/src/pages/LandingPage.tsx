import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  ArrowRight,
  Award,
  ChevronDown,
  Code2,
  Compass,
  GitBranch,
  Info,
  Mic,
  Sparkles,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { LiquidGlassBackground } from "../components/LiquidGlassBackground";
import { useCareerStore } from "../store/useCareerStore";
import {
  CAREEROS_CONTACT_EMAIL,
  bugReportMailto,
  buildMailtoUrl,
  generalEnquiryMailto,
  helpRequestMailto,
  userQuestionMailto,
} from "../utils/contactEmail";

const TAGLINE = "Try the real job before you commit to the career.";

const WORKSPACE_PREVIEW_ITEMS = [
  { label: "Career Explorer", icon: Compass },
  { label: "Job Simulator", icon: Code2 },
  { label: "SpeakFlow", icon: Mic },
  { label: "RepoLens", icon: GitBranch },
  { label: "AI Companion", icon: Sparkles },
  { label: "Personal Brand", icon: Award },
] as const;

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Explore careers",
    description: "Browse roles and compare real responsibilities before committing.",
    chips: ["Software", "AI / ML", "UI / UX"],
  },
  {
    step: "02",
    title: "Experience realistic tasks",
    description: "Try simulations, speaking prompts, debates, and codebase walkthroughs.",
    chips: ["Task brief", "SpeakFlow", "RepoLens"],
  },
  {
    step: "03",
    title: "Take your next step",
    description: "See where your strengths fit and keep applications organised.",
    chips: ["Interested", "Applied", "Interview"],
  },
] as const;

const FAQS = [
  {
    question: "Who is CareerOS for?",
    answer:
      "CareerOS is designed for students and early-career professionals who want to understand real technology roles before committing to a specific path.",
  },
  {
    question: "Do I need professional experience to use it?",
    answer:
      "No. You can begin by exploring roles, reviewing responsibilities, and trying starter simulations at your own pace.",
  },
  {
    question: "What can I do with CareerOS?",
    answer:
      "You can explore career paths, practise role-specific tasks in Job Simulator, rehearse speaking and debate in SpeakFlow, inspect and pitch repositories with RepoLens, and use the multilingual AI Companion for personal branding, emotional intelligence, constructive feedback, and localized Content Studio intros.",
  },
  {
    question: "Can I explore different career paths?",
    answer:
      "Yes. You can browse and enrol in multiple roles—such as Software Engineering, Full Stack Development, AI/ML, Data Analysis, Cybersecurity, and UI/UX Design—to compare how the work feels.",
  },
  {
    question: "How do I get started?",
    answer:
      "Select Sign Up to create an account. Profile setup is optional, so you can personalise your workspace right away or skip directly to exploring.",
  },
] as const;

function useTypewriter(text: string, speedMs = 32): string {
  const [typed, setTyped] = useState(() => {
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return reduced ? text : "";
  });

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      setTyped(text);
      return;
    }

    let index = 0;
    setTyped("");

    const intervalId = window.setInterval(() => {
      index += 1;
      setTyped(text.slice(0, index));
      if (index >= text.length) {
        window.clearInterval(intervalId);
      }
    }, speedMs);

    return () => window.clearInterval(intervalId);
  }, [text, speedMs]);

  return typed;
}

function useScrollReveal() {
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(() => {
    if (typeof window === "undefined") return true;
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return reduced || typeof IntersectionObserver === "undefined";
  });

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return { ref, visible };
}

export function LandingPage() {
  const sessionEmail = useCareerStore((state) => state.sessionEmail);
  const dashboardTarget = sessionEmail ? "/dashboard" : "/auth?mode=signin";

  const typedTagline = useTypewriter(TAGLINE);
  const howItWorksReveal = useScrollReveal();
  const faqReveal = useScrollReveal();
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [questionText, setQuestionText] = useState("");
  const [questionEmail, setQuestionEmail] = useState("");
  const [questionError, setQuestionError] = useState<string | null>(null);
  const [draftUrl, setDraftUrl] = useState<string | null>(null);

  const handleQuestionSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = questionText.trim();
    if (!cleaned) {
      setQuestionError("Please enter your question before opening an email draft.");
      setDraftUrl(null);
      return;
    }
    setQuestionError(null);
    const url = userQuestionMailto(cleaned, questionEmail);
    setDraftUrl(url);
    window.location.href = url;
  };

  return (
    <div className="relative min-h-screen overflow-x-clip text-[#1E242B]">
      {/* Subtle interactive dotted-grid background with cursor spotlight */}
      <LiquidGlassBackground />

      {/* 1. Clean minimal header */}
      <header className="sticky top-0 z-30 border-b border-[#0B2545]/6 bg-[#FAF6F0]/72 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link to="/" aria-label="CareerOS home">
            <BrandLogo />
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-4">
            <a
              href="#contact"
              className="hidden rounded-full px-3.5 py-2 text-sm font-medium text-[#1E242B]/80 hover:bg-[#0B2545]/5 hover:text-[#0B2545] sm:inline-flex"
            >
              Contact Us
            </a>
            <Link
              to="/auth?mode=signup"
              className="rounded-full px-3.5 py-2 text-sm font-medium text-[#0B2545] hover:bg-[#DCEBF5]/60"
            >
              Sign Up
            </Link>
            <Link
              to={dashboardTarget}
              className="rounded-full border border-[#0B2545]/12 bg-white/85 px-4 py-2 text-sm font-semibold text-[#0B2545] shadow-xs hover:border-[#2E6F9E]/40 hover:bg-white"
            >
              Go to Dashboard
            </Link>
          </nav>
        </div>
      </header>

      <main className="relative z-10">
        {/* 2. Balanced centered hero inspired by the Sarvam reference */}
        <section className="mx-auto max-w-5xl px-5 pt-16 pb-16 sm:px-8 sm:pt-24 sm:pb-24">
          <div className="mx-auto max-w-3xl text-center">
            <p
              className="hero-enter inline-flex min-h-[1.75rem] items-center rounded-full border border-[#0B2545]/10 bg-white/65 px-4 py-1 text-xs font-medium tracking-wide text-[#2E6F9E] backdrop-blur-sm"
              aria-label={TAGLINE}
            >
              <span aria-hidden="true">{typedTagline}</span>
              {typedTagline.length < TAGLINE.length && (
                <span
                  aria-hidden="true"
                  className="ml-0.5 inline-block h-3 w-[1.5px] bg-[#2E6F9E]"
                />
              )}
            </p>

            <h1
              className="hero-enter-delay-1 mt-7 text-5xl leading-[1.05] font-medium tracking-tight text-[#0B2545] sm:text-6xl lg:text-7xl"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              Don&apos;t just choose a career.{" "}
              <span className="italic text-[#2E6F9E]">Experience</span> it.
            </h1>

            <p className="hero-enter-delay-1 mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[#5A6470] sm:text-lg">
              Explore career paths, take on realistic job simulations, strengthen your
              communication, understand codebases and manage your applications — all in one
              place.
            </p>

            <div className="hero-enter-delay-2 mt-9 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/auth?mode=signup"
                className="inline-flex items-center justify-center rounded-full bg-[#0B2545] px-7 py-3 text-sm font-semibold text-[#FAF6F0] shadow-sm hover:-translate-y-0.5 hover:bg-[#2E6F9E] hover:shadow-[0_12px_28px_-10px_rgba(46,111,158,0.45)]"
              >
                Sign Up
              </Link>
              <a
                href="#contact"
                className="inline-flex items-center justify-center rounded-full border border-[#0B2545]/12 bg-white/80 px-7 py-3 text-sm font-semibold text-[#0B2545] backdrop-blur-sm hover:-translate-y-0.5 hover:border-[#2E6F9E]/40 hover:bg-white hover:shadow-sm"
              >
                Contact Us
              </a>
            </div>
          </div>

          {/* Career Workspace preview panel with faint ocean-blue glow */}
          <div className="hero-enter-delay-2 relative mx-auto mt-14 max-w-4xl sm:mt-16">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-4 -z-10 rounded-[2.25rem] opacity-60 blur-2xl"
              style={{
                background:
                  "radial-gradient(ellipse at 50% 50%, rgba(139,186,217,0.34), rgba(220,235,245,0.14) 55%, transparent 78%)",
              }}
            />
            <div
              className="glass-panel rounded-3xl p-5 shadow-[0_24px_60px_-24px_rgba(46,111,158,0.25)] sm:p-6"
              aria-label="CareerOS workspace overview"
            >
              <div className="flex items-center justify-between border-b border-[#0B2545]/8 pb-4">
                <span className="text-xs font-semibold tracking-wider text-[#0B2545] uppercase">
                  Career Workspace
                </span>
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2 w-2 rounded-full bg-[#0B2545]/20" />
                  <span className="h-2 w-2 rounded-full bg-[#2E6F9E]/35" />
                  <span className="h-2 w-2 rounded-full bg-[#8BBAD9]/60" />
                </div>
              </div>

              <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {WORKSPACE_PREVIEW_ITEMS.map(({ label, icon: Icon }) => (
                  <li
                    key={label}
                    className="group flex items-center justify-between rounded-2xl border border-[#0B2545]/8 bg-[#FAF6F0]/75 px-4 py-3.5 text-sm font-medium text-[#0B2545] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#2E6F9E]/40 hover:bg-white hover:shadow-[0_10px_24px_-12px_rgba(46,111,158,0.28)]"
                  >
                    <span className="inline-flex items-center gap-3">
                      <Icon className="h-4 w-4 text-[#2E6F9E] transition-all duration-200 group-hover:scale-110 group-hover:text-[#0B2545]" />
                      {label}
                    </span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-[#5A6470]/60 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#2E6F9E]"
                      aria-hidden="true"
                    />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 3. How It Works — three connected step cards */}
        <section
          ref={howItWorksReveal.ref}
          className={`reveal-section mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20 ${
            howItWorksReveal.visible ? "is-visible" : ""
          }`}
        >
          <div className="max-w-xl">
            <p className="text-xs font-semibold tracking-[0.16em] text-[#2E6F9E] uppercase">
              How it works
            </p>
            <h2
              className="mt-3 text-4xl font-medium tracking-tight text-[#0B2545]"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              Three steps from curiosity to clarity.
            </h2>
          </div>

          <div className="relative mt-12">
            <div
              aria-hidden="true"
              className="step-rail absolute top-11 right-16 left-16 hidden h-[1.5px] md:block"
            />

            <div className="relative grid gap-6 md:grid-cols-3">
              {HOW_IT_WORKS.map((item, index) => (
                <div
                  key={item.step}
                  style={{ transitionDelay: `${index * 80}ms` }}
                  className="glass-panel flex flex-col justify-between rounded-3xl p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[#2E6F9E]/40 hover:shadow-[0_18px_42px_-16px_rgba(46,111,158,0.28)]"
                >
                  <div>
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#0B2545] text-xs font-semibold text-[#FAF6F0]">
                      {item.step}
                    </span>
                    <h3 className="mt-5 text-lg font-semibold tracking-tight text-[#0B2545]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#5A6470]">
                      {item.description}
                    </p>
                  </div>

                  <div className="mt-5 flex flex-wrap gap-1.5 border-t border-[#0B2545]/8 pt-4">
                    {item.chips.map((chip) => (
                      <span
                        key={chip}
                        className="rounded-full bg-[#DCEBF5]/75 px-3 py-1 text-[11px] font-medium text-[#0B2545]"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. FAQ & Contact / Question section */}
        <section
          ref={faqReveal.ref}
          className={`reveal-section mx-auto max-w-4xl px-5 py-16 sm:px-8 sm:py-20 ${
            faqReveal.visible ? "is-visible" : ""
          }`}
        >
          <div className="text-center">
            <p className="text-xs font-semibold tracking-[0.16em] text-[#2E6F9E] uppercase">
              Questions
            </p>
            <h2
              className="mt-3 text-4xl font-medium tracking-tight text-[#0B2545]"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              Frequently asked questions
            </h2>
          </div>

          <div className="mt-12 divide-y divide-[#0B2545]/12 border-y border-[#0B2545]/12">
            {FAQS.map((faq, index) => {
              const isOpen = openFaqIndex === index;
              return (
                <div key={faq.question}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                    className="-mx-3 flex w-[calc(100%+1.5rem)] items-center justify-between gap-4 rounded-xl px-3 py-5 text-left transition-colors hover:bg-[#DCEBF5]/30"
                  >
                    <span className="text-base font-medium text-[#0B2545]">{faq.question}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#2E6F9E] transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  <div className={`faq-panel ${isOpen ? "is-open" : ""}`} aria-hidden={!isOpen}>
                    <div className="faq-panel-inner">
                      <p className="pb-5 text-sm leading-relaxed text-[#5A6470]">{faq.answer}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Contact / Ask a Question form — opens a real mailto draft */}
          <form
            id="contact"
            onSubmit={handleQuestionSubmit}
            noValidate
            className="glass-panel mt-10 scroll-mt-24 rounded-3xl p-6 sm:p-7"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-semibold text-[#0B2545]">Contact Us / Ask a Question</h3>
                <p className="mt-1 text-sm text-[#5A6470]">
                  Opens a pre-filled email draft to{" "}
                  <a
                    href={generalEnquiryMailto()}
                    className="font-medium text-[#2E6F9E] hover:underline"
                  >
                    {CAREEROS_CONTACT_EMAIL}
                  </a>{" "}
                  in your email app.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-[1.4fr_1fr]">
              <div>
                <label htmlFor="faq-question" className="block text-xs font-medium text-[#0B2545]">
                  Your question <span className="text-[#B42318]">*</span>
                </label>
                <input
                  id="faq-question"
                  type="text"
                  required
                  value={questionText}
                  onChange={(e) => {
                    setQuestionText(e.target.value);
                    if (questionError) setQuestionError(null);
                  }}
                  placeholder="Ask anything about CareerOS..."
                  className="mt-1.5 w-full rounded-xl border border-[#0B2545]/15 bg-white/80 px-3.5 py-2.5 text-sm text-[#1E242B] transition-colors placeholder:text-[#5A6470]/65 focus:border-[#2E6F9E] focus:ring-2 focus:ring-[#2E6F9E]/20 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="faq-email" className="block text-xs font-medium text-[#0B2545]">
                  Email (optional)
                </label>
                <input
                  id="faq-email"
                  type="email"
                  value={questionEmail}
                  onChange={(e) => setQuestionEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 w-full rounded-xl border border-[#0B2545]/15 bg-white/80 px-3.5 py-2.5 text-sm text-[#1E242B] transition-colors placeholder:text-[#5A6470]/65 focus:border-[#2E6F9E] focus:ring-2 focus:ring-[#2E6F9E]/20 focus:outline-none"
                />
              </div>
            </div>

            {questionError && (
              <p role="alert" className="mt-3 text-xs font-medium text-[#B42318]">
                {questionError}
              </p>
            )}

            {draftUrl && (
              <p role="status" className="mt-3 rounded-xl bg-[#DCEBF5]/55 px-3.5 py-2.5 text-xs text-[#0B2545]">
                Your email draft is ready — please review and press <strong>Send</strong> in your
                email app (opening a draft does not send it automatically).{" "}
                <a href={draftUrl} className="font-semibold text-[#2E6F9E] underline">
                  Open draft again
                </a>
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs text-[#5A6470]">
                <Info className="h-3.5 w-3.5 text-[#2E6F9E]" />
                <span>You&apos;ll send the email directly from your default email app.</span>
              </span>
              <button
                type="submit"
                className="rounded-full bg-[#0B2545] px-5 py-2 text-xs font-semibold text-[#FAF6F0] transition-colors hover:bg-[#2E6F9E]"
              >
                Open Email Draft
              </button>
            </div>
          </form>
        </section>
      </main>

      {/* 5. Footer consistent with authenticated shell */}
      <footer className="relative z-10 border-t border-[#0B2545]/10 bg-[#FAF6F0]/75 backdrop-blur-sm">
        <div className="mx-auto max-w-6xl space-y-4 px-5 py-8 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <BrandLogo size="sm" />
            <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#5A6470]">
              <a href="#contact" className="hover:text-[#0B2545]">
                Contact Us
              </a>
              <Link to="/auth?mode=signup" className="hover:text-[#0B2545]">
                Sign Up
              </Link>
              <Link to={dashboardTarget} className="hover:text-[#0B2545]">
                Go to Dashboard
              </Link>
            </div>
          </div>
          <nav
            aria-label="Footer links"
            className="flex flex-wrap gap-x-5 gap-y-2 border-t border-[#0B2545]/8 pt-4 text-xs text-[#45515E]"
          >
            <a href="#contact" className="hover:text-[#0B2545] hover:underline">Connect with Us</a>
            <Link to={dashboardTarget} className="hover:text-[#0B2545] hover:underline">About Us</Link>
            <Link to="/workspace?tab=explorer" className="hover:text-[#0B2545] hover:underline">Career Explorer</Link>
            <Link to="/" className="hover:text-[#0B2545] hover:underline">Home</Link>
            <a href={buildMailtoUrl("CareerOS - Credits & Attribution Enquiry")} className="hover:text-[#0B2545] hover:underline">Credits</a>
            <a href={helpRequestMailto()} className="hover:text-[#0B2545] hover:underline">Help Center</a>
            <a href={buildMailtoUrl("CareerOS - Summons / Legal Notice Enquiry")} className="hover:text-[#0B2545] hover:underline">Summons Notices</a>
            <a href={bugReportMailto("/")} className="hover:text-[#0B2545] hover:underline">Report Issues</a>
            <a href={buildMailtoUrl("CareerOS - Privacy Policy Request")} className="hover:text-[#0B2545] hover:underline">Privacy Policy</a>
            <a href={buildMailtoUrl("CareerOS - Terms and Conditions Request")} className="hover:text-[#0B2545] hover:underline">Terms and Conditions</a>
            <a href={buildMailtoUrl("CareerOS - Trust & Safety Enquiry")} className="hover:text-[#0B2545] hover:underline">Trust &amp; Safety</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
