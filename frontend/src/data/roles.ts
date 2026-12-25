export interface CareerRole {
  id: string;
  title: string;
  track: string;
  summary: string;
  responsibilities: string[];
  coreSkills: string[];
  softSkills: string[];
  sampleTask: {
    title: string;
    duration: string;
    brief: string;
    criteria: string[];
  };
}

export const CAREER_ROLES: CareerRole[] = [
  {
    id: "software-engineer",
    title: "Software Engineer",
    track: "Engineering",
    summary:
      "Design reliable APIs, debug production issues, and ship maintainable code tested end to end.",
    responsibilities: [
      "Implement backend endpoints with clear contracts",
      "Debug failing logic and write automated tests",
      "Review pull requests for clarity and performance",
    ],
    coreSkills: ["TypeScript", "Data Structures", "REST APIs", "Testing", "Git"],
    softSkills: ["Technical writing", "Structured debugging", "Stakeholder updates"],
    sampleTask: {
      title: "Build a Rate-Limited Feedback Endpoint",
      duration: "60 min",
      brief:
        "Implement a validated POST endpoint that stores user feedback, rejects malformed payloads with clear error codes, and handles duplicate submissions cleanly.",
      criteria: [
        "Input validation rejects missing or oversized fields",
        "Duplicate payload returns HTTP 409 with structured JSON",
        "Automated tests cover happy path and edge cases",
      ],
    },
  },
  {
    id: "full-stack-developer",
    title: "Full Stack Developer",
    track: "Engineering",
    summary:
      "Own complete product slices across responsive React interfaces, Node APIs, and MongoDB schemas.",
    responsibilities: [
      "Translate user flows into reusable UI components",
      "Connect frontend forms to validated backend APIs",
      "Model collections with indexes and ownership checks",
    ],
    coreSkills: ["React", "TypeScript", "Node.js", "Express", "MongoDB"],
    softSkills: ["Product thinking", "Prioritisation", "Clear handoffs"],
    sampleTask: {
      title: "Ship a Saved Applications Filter Flow",
      duration: "75 min",
      brief:
        "Build a stage-filterable tracker view backed by a paginated REST query with URL state persistence and empty-state guidance.",
      criteria: [
        "Filter chips stay synced with URL query parameters",
        "Loading, empty, and error states are handled gracefully",
        "Backend query enforces authenticated user ownership",
      ],
    },
  },
  {
    id: "ai-ml-engineer",
    title: "AI / ML Engineer",
    track: "Applied AI",
    summary:
      "Build grounded LLM workflows, evaluate output quality, and turn model capabilities into reliable features.",
    responsibilities: [
      "Design structured prompts with schema validation",
      "Measure hallucination, latency, and failure rates",
      "Integrate speech, translation, and reasoning APIs safely",
    ],
    coreSkills: ["Python / TS", "Prompt Engineering", "Evaluation", "APIs", "Data Hygiene"],
    softSkills: ["Evidence-based judgment", "Risk framing", "Experiment logging"],
    sampleTask: {
      title: "Validate Structured Evaluation Outputs",
      duration: "60 min",
      brief:
        "Wrap an AI grading call with a strict schema parser, timeout handling, and fallback messaging when model output is malformed.",
      criteria: [
        "Invalid JSON or missing rubric keys never crash the UI",
        "Request timeout cancels cleanly via AbortController",
        "Confidence notes explain missing evidence honestly",
      ],
    },
  },
  {
    id: "data-analyst",
    title: "Data Analyst",
    track: "Analytics",
    summary:
      "Turn raw datasets into clear decisions using SQL, exploratory analysis, and concise storytelling.",
    responsibilities: [
      "Clean messy records and flag missing segments",
      "Define reliable metrics before building visuals",
      "Present recommendations tied to business trade-offs",
    ],
    coreSkills: ["SQL", "Spreadsheets", "Python", "Data Visualisation", "Statistics"],
    softSkills: ["Executive storytelling", "Curiosity", "Precision"],
    sampleTask: {
      title: "Diagnose a Weekly Drop-Off Funnel",
      duration: "50 min",
      brief:
        "Inspect onboarding funnel counts, isolate where learners exit most frequently, and write a concise one-page memo proposing two testable fixes.",
      criteria: [
        "Separates correlation from verified causes",
        "Highlights sample-size or missing-data caveats",
        "Recommends measurable success metrics",
      ],
    },
  },
  {
    id: "cybersecurity-engineer",
    title: "Cybersecurity Engineer",
    track: "Security",
    summary:
      "Spot vulnerabilities early, harden authentication flows, and communicate risk clearly to builders.",
    responsibilities: [
      "Audit API endpoints for auth and IDOR gaps",
      "Review cookie, CORS, and secret-handling policies",
      "Document reproducible findings and mitigations",
    ],
    coreSkills: ["OWASP Top 10", "Auth & JWT", "HTTP Security", "Threat Modeling", "Logging"],
    softSkills: ["Calm incident communication", "Attention to detail", "Pragmatism"],
    sampleTask: {
      title: "Review a Cookie Auth Configuration",
      duration: "45 min",
      brief:
        "Examine a sample Express CORS + JWT cookie setup, identify three misconfigurations, and write patched settings with brief rationale.",
      criteria: [
        "Flags missing httpOnly, secure, or SameSite controls",
        "Catches overly permissive wildcard CORS with credentials",
        "Notes server-side ownership check requirements",
      ],
    },
  },
  {
    id: "ui-ux-designer",
    title: "UI / UX Designer",
    track: "Design",
    summary:
      "Shape calm, intuitive journeys through research, wireframes, design systems, and usability testing.",
    responsibilities: [
      "Map core user journeys and friction points",
      "Maintain accessible typography, spacing, and contrast",
      "Explain trade-offs during design critiques",
    ],
    coreSkills: ["Information Architecture", "Figma", "Design Systems", "Accessibility", "Prototyping"],
    softSkills: ["Empathy", "Critique clarity", "Cross-functional alignment"],
    sampleTask: {
      title: "Redesign an Optional Onboarding Flow",
      duration: "55 min",
      brief:
        "Sketch a two-step onboarding experience that lets busy students either paste an AI summary or skip straight into the product without friction.",
      criteria: [
        "Skip path is visible and never punitive",
        "Review step gives users control before saving",
        "Keyboard focus and contrast meet WCAG AA",
      ],
    },
  },
];

export const SPEAKING_TOPICS = [
  "Walk me through a project you are proud of and one trade-off you made.",
  "Should early-career engineers specialise deeply or stay broad for two years?",
  "Explain a technical concept you learned recently to someone non-technical.",
  "Describe a time something broke right before a deadline and how you responded.",
] as const;

export const DEBATE_PROMPTS = [
  {
    id: "ai-coding",
    topic: "AI coding assistants help juniors learn faster than reading docs alone.",
    category: "Engineering",
  },
  {
    id: "breadth-depth",
    topic: "Early-career developers should build full-stack breadth before specialising.",
    category: "Career Strategy",
  },
  {
    id: "take-home-vs-live",
    topic: "Realistic take-home simulations evaluate talent better than timed algorithms.",
    category: "Hiring",
  },
] as const;

