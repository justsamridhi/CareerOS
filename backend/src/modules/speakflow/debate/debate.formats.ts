import type { DebateTopicTemplate, PhaseTimingConfig } from "./debate.types.js";

export const DEFAULT_2V2_TIMINGS: PhaseTimingConfig = {
  preparation: 120, // 2 minutes
  opening: 90,
  constructive: 90,
  cross_examination: 45,
  rebuttal: 60,
  closing: 60,
  voting: 60,
};

export const DEBATE_TOPICS: readonly DebateTopicTemplate[] = [
  {
    id: "tech-ai-code-review",
    category: "technology_ai",
    categoryLabel: "Technology & AI",
    motion: "Should AI-generated code be accepted in production without a human review?",
    neutralBriefing:
      "AI coding assistants accelerate delivery, yet teams debate accountability, security risks, subtle logic bugs, and review bottlenecks.",
    suggestedAnglesFor: ["Automated verification and test coverage", "Shipping velocity for small teams"],
    suggestedAnglesAgainst: ["Accountability and security risks", "Loss of shared team understanding"],
  },
  {
    id: "career-skills-vs-comm",
    category: "career_workplace",
    categoryLabel: "Career & Workplace",
    motion: "Should companies prioritise technical skills over communication skills when hiring?",
    neutralBriefing:
      "Hiring managers balance immediate technical execution against long-term collaboration, stakeholder alignment, and mentoring.",
    suggestedAnglesFor: ["Objective technical baseline", "Role-specific execution needs"],
    suggestedAnglesAgainst: ["Team velocity depends on clear communication", "Technical gaps are easier to train"],
  },
  {
    id: "career-remote-default",
    category: "career_workplace",
    categoryLabel: "Career & Workplace",
    motion: "Should remote work become the default for software teams?",
    neutralBriefing:
      "Distributed teams offer focus time and wider hiring pools, while in-person offices can support spontaneous collaboration and onboarding.",
    suggestedAnglesFor: ["Access to diverse talent", "Deep work and autonomy"],
    suggestedAnglesAgainst: ["Early-career mentorship challenges", "Cross-team alignment friction"],
  },
  {
    id: "edu-projects-vs-exams",
    category: "education",
    categoryLabel: "Education & University",
    motion: "Should universities prioritise practical projects over written examinations?",
    neutralBriefing:
      "Educators weigh hands-on workplace readiness against standardised fairness and individual mastery verification.",
    suggestedAnglesFor: ["Applied problem solving and portfolios", "Alignment with industry hiring"],
    suggestedAnglesAgainst: ["Ensuring individual authorship", "Testing broad foundational theory"],
  },
  {
    id: "biz-growth-vs-profit",
    category: "business",
    categoryLabel: "Business & Entrepreneurship",
    motion: "Should an early-stage startup prioritise rapid growth over profitability?",
    neutralBriefing:
      "Founders choose between capturing market share quickly with external funding or building durable unit economics early.",
    suggestedAnglesFor: ["Network effects and market timing", "Attracting venture capital and talent"],
    suggestedAnglesAgainst: ["Survival during funding downturns", "Sustainable customer value"],
  },
  {
    id: "env-city-congestion",
    category: "environment",
    categoryLabel: "Environment & Sustainability",
    motion: "Should major cities charge congestion fees for private cars during peak hours?",
    neutralBriefing:
      "Urban planners balance emission reductions and public-transit funding against affordability for daily commuters.",
    suggestedAnglesFor: ["Reduced traffic and air pollution", "Revenue reinvested into transit"],
    suggestedAnglesAgainst: ["Financial impact on lower-income commuters", "Need for better transit first"],
  },
  {
    id: "ethics-social-age",
    category: "ethics_society",
    categoryLabel: "Ethics & Society",
    motion: "Should social media platforms require age verification for users under 16?",
    neutralBriefing:
      "Policy debates weigh youth mental-health safeguards against privacy, data security, and access to information.",
    suggestedAnglesFor: ["Protecting minors from harmful design", "Clearer platform accountability"],
    suggestedAnglesAgainst: ["Privacy risks of ID collection", "Exclusion of vulnerable youth"],
  },
] as const;

export function getTopicById(id: string): DebateTopicTemplate | undefined {
  return DEBATE_TOPICS.find((t) => t.id === id);
}

