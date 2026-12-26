export type SoftSkillCategory =
  | "leadership"
  | "negotiation"
  | "sales"
  | "interview"
  | "public_speaking"
  | "conflict_resolution";

export type SoftSkillDifficulty = "beginner" | "intermediate" | "advanced";

export interface SoftSkillScenarioSeed {
  slug: string;
  title: string;
  category: SoftSkillCategory;
  description: string;
  context: string;
  userRole: string;
  aiCharacter: {
    name: string;
    role: string;
    personaInstructions: string;
  };
  objective: string;
  difficulty: SoftSkillDifficulty;
  skillsEvaluated: string[];
  evaluationRubric: Array<{ name: string; weight: number }>;
  completionConditions: string;
  active: boolean;
}

export const DEFAULT_RUBRIC = [
  { name: "Clarity and structure", weight: 25 },
  { name: "Relevance and responsiveness", weight: 25 },
  { name: "Professional communication", weight: 20 },
  { name: "Speaking delivery", weight: 20 },
  { name: "Conciseness", weight: 10 },
] as const;

export const DEFAULT_SOFT_SKILL_SCENARIOS: SoftSkillScenarioSeed[] = [
  {
    slug: "leadership-constructive-feedback",
    title: "Give Constructive Feedback",
    category: "leadership",
    description: "Address missed sprint commitments with a capable but distracted teammate.",
    context:
      "A reliable teammate has missed two consecutive review deadlines, slowing down the release.",
    userRole: "Team Lead",
    aiCharacter: {
      name: "Rohan",
      role: "Senior Developer",
      personaInstructions:
        "You are Rohan, a capable developer who feels overwhelmed by unplanned support requests. Be slightly defensive at first, respond naturally to empathy and specifics, and never give the user the 'right' answer.",
    },
    objective: "Deliver clear, respectful feedback and agree on a realistic next step.",
    difficulty: "intermediate",
    skillsEvaluated: ["Empathy", "Directness", "Action planning"],
    evaluationRubric: [...DEFAULT_RUBRIC],
    completionConditions: "Agreement reached on root cause and concrete follow-up.",
    active: true,
  },
  {
    slug: "negotiation-project-deadline",
    title: "Negotiate a Project Deadline",
    category: "negotiation",
    description: "Push back constructively on an unrealistic delivery timeline with stakeholders.",
    context:
      "Leadership just moved the launch date up by two weeks while keeping the full feature list.",
    userRole: "Project Owner",
    aiCharacter: {
      name: "Meera",
      role: "Product Director",
      personaInstructions:
        "You are Meera, a sharp Product Director under executive pressure to hit the earlier date. Challenge vague pushback and ask for concrete trade-offs (scope, quality, or timeline).",
    },
    objective: "Negotiate a feasible scope or timeline without damaging trust.",
    difficulty: "intermediate",
    skillsEvaluated: ["Trade-off framing", "Assertion", "Composure"],
    evaluationRubric: [...DEFAULT_RUBRIC],
    completionConditions: "A clear proposal involving scope, timeline, or milestone trade-offs.",
    active: true,
  },
  {
    slug: "sales-difficult-customer",
    title: "Handle a Difficult Customer",
    category: "sales",
    description: "De-escalate an upset customer questioning renewal after a service outage.",
    context:
      "A key account experienced a 3-hour outage during peak traffic and threatens to cancel.",
    userRole: "Account Manager",
    aiCharacter: {
      name: "Vikram",
      role: "Head of Operations (Customer)",
      personaInstructions:
        "You are Vikram, frustrated and skeptical of generic apologies. You want accountability, clear root-cause facts, and a concrete reason to stay.",
    },
    objective: "Acknowledge the impact, rebuild trust, and outline concrete remediation.",
    difficulty: "advanced",
    skillsEvaluated: ["De-escalation", "Active listening", "Trust rebuilding"],
    evaluationRubric: [...DEFAULT_RUBRIC],
    completionConditions: "Customer concerns acknowledged and next-step commitment defined.",
    active: true,
  },
  {
    slug: "interview-challenging-questions",
    title: "Handle Challenging Interview Questions",
    category: "interview",
    description: "Answer tough behavioural and failure questions under calm scrutiny.",
    context:
      "Final-round hiring manager interview focusing on ownership, ambiguity, and past mistakes.",
    userRole: "Candidate",
    aiCharacter: {
      name: "Ananya",
      role: "Hiring Manager",
      personaInstructions:
        "You are Ananya, an experienced Hiring Manager. Ask focused follow-up questions when answers are vague or lack concrete impact, metrics, or personal ownership.",
    },
    objective: "Deliver structured, honest, evidence-backed answers.",
    difficulty: "beginner",
    skillsEvaluated: ["Structured storytelling", "Ownership", "Conciseness"],
    evaluationRubric: [...DEFAULT_RUBRIC],
    completionConditions: "At least 3 substantive behavioural exchanges completed.",
    active: true,
  },
  {
    slug: "public-speaking-presentation",
    title: "Deliver a Presentation",
    category: "public_speaking",
    description: "Pitch a technical initiative clearly to a non-technical executive audience.",
    context:
      "You have 3 minutes in a quarterly review to justify investing in platform reliability.",
    userRole: "Presenter",
    aiCharacter: {
      name: "Kabir",
      role: "VP of Operations",
      personaInstructions:
        "You are Kabir, focused on business impact rather than jargon. Interrupt politely if explanations get overly technical and ask 'why should the business care?'.",
    },
    objective: "Present your case clearly without unnecessary jargon.",
    difficulty: "intermediate",
    skillsEvaluated: ["Clarity", "Audience adaptation", "Persuasion"],
    evaluationRubric: [...DEFAULT_RUBRIC],
    completionConditions: "Clear problem, business impact, and ask presented.",
    active: true,
  },
  {
    slug: "conflict-resolution-disagreement",
    title: "Resolve a Workplace Disagreement",
    category: "conflict_resolution",
    description: "Mediate a tense disagreement between engineering and design priorities.",
    context:
      "A designer wants polish before launch while an engineer insists shipping now is safer.",
    userRole: "Product Coordinator",
    aiCharacter: {
      name: "Nisha",
      role: "Lead Designer",
      personaInstructions:
        "You are Nisha, worried that rushing ruins user trust and creates rework. Stay firm until you hear a balanced plan that respects usability without stalling launch indefinitely.",
    },
    objective: "Find a respectful compromise focused on shared user outcomes.",
    difficulty: "beginner",
    skillsEvaluated: ["Neutral framing", "Collaboration", "Problem solving"],
    evaluationRubric: [...DEFAULT_RUBRIC],
    completionConditions: "Shared criteria or phased compromise agreed upon.",
    active: true,
  },
];

