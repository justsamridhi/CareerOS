export interface BrandActivityStep {
  key: string;
  prompt: string;
  example: string;
  tip: string;
  optional?: boolean;
}

export interface BrandActivityDefinition {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  area: "identity" | "brand";
  estimatedMinutes: number;
  /** Marks private identity reflections as optional and clearly labeled private. */
  sensitive: boolean;
  steps: readonly BrandActivityStep[];
}

/**
 * 9 original interactive activities inspired by the Personal Brand Workbook
 * (Document -> Distil -> Validate) and the conceptual 4-orientation model of identity
 * (Personal, Relational, Social, Collective). Contains ZERO copied copyrighted items
 * or personal workbook answers.
 */
export const BRAND_ACTIVITIES: readonly BrandActivityDefinition[] = [
  {
    id: "discover-strengths",
    order: 1,
    title: "Discover Your Strengths",
    subtitle: "Spot the skills that energise you and the areas you want to grow.",
    area: "identity",
    estimatedMinutes: 6,
    sensitive: false,
    steps: [
      {
        key: "acknowledged",
        prompt: "What strengths do friends, classmates, or teammates often notice in you?",
        example: "Example: Staying calm during deadline pressure and organising group tasks.",
        tip: "Think of moments when someone thanked you or asked for your help.",
      },
      {
        key: "energising",
        prompt: "Which tasks make time fly because you genuinely enjoy doing them?",
        example: "Example: Debugging a tricky issue or turning messy notes into a clean plan.",
        tip: "Motivating skills are ones you want in your everyday career.",
      },
      {
        key: "draining",
        prompt: "Which skills can you do well, yet feel drained using every day?",
        example: "Example: Polishing slide fonts for hours when you prefer problem solving.",
        tip: "Knowing your burnout skills helps you choose healthier roles.",
        optional: true,
      },
      {
        key: "growth_area",
        prompt: "What is one skill you want to practise next to reach your goals?",
        example: "Example: Speaking clearly during technical project walkthroughs.",
        tip: "Pick something realistic you can build over the next 30 days.",
      },
    ],
  },
  {
    id: "find-your-why",
    order: 2,
    title: "Find Your Why",
    subtitle: "Clarify your top values, motivations, passions, and sense of purpose.",
    area: "identity",
    estimatedMinutes: 7,
    sensitive: true,
    steps: [
      {
        key: "top_values",
        prompt: "Name 3 to 5 values that matter most to you in work and life.",
        example: "Example: Curiosity, integrity, reliability, creativity, kindness.",
        tip: "Values act like a compass when comparing two opportunities.",
      },
      {
        key: "value_meaning",
        prompt: "Pick your #1 value and explain in one sentence what it means to you.",
        example: "Example: 'Growth' means learning by building real things, not just reading theory.",
        tip: "Two people can pick the same word for very different reasons.",
      },
      {
        key: "passion_pattern",
        prompt: "What activities or causes make you feel most engaged and curious?",
        example: "Example: Helping beginners understand tech or combining design with code.",
        tip: "Look for a thread connecting what you enjoy outside and inside class.",
      },
      {
        key: "future_purpose",
        prompt: "In 3 to 5 years, what kind of impact do you hope your work creates?",
        example: "Example: Building useful tools that save time for everyday students and teams.",
        tip: "Write in first person: 'I want to...' or 'I hope to...'",
        optional: true,
      },
    ],
  },
  {
    id: "x-factor",
    order: 3,
    title: "Discover Your X Factor",
    subtitle: "Define the combination that makes your contribution distinct and memorable.",
    area: "identity",
    estimatedMinutes: 5,
    sensitive: false,
    steps: [
      {
        key: "unique_blend",
        prompt: "What 2 or 3 skills or interests combine well in you?",
        example: "Example: Structured backend thinking + clear visual communication.",
        tip: "Distinctiveness usually comes from a combination, not a single rare skill.",
      },
      {
        key: "problem_solved",
        prompt: "What kind of problem do you enjoy helping others solve?",
        example: "Example: Turning unclear project requirements into working prototypes.",
        tip: "Be specific about the outcome people experience when working with you.",
      },
      {
        key: "value_promise",
        prompt: "Finish this sentence: 'People can count on me to...'",
        example: "Example: 'People can count on me to break big tasks down and follow through.'",
        tip: "Keep it honest and backed by at least one real example.",
      },
    ],
  },
  {
    id: "understand-yourself",
    order: 4,
    title: "Understand Yourself",
    subtitle: "Reflect privately on personal, relational, social, and community identity.",
    area: "identity",
    estimatedMinutes: 6,
    sensitive: true,
    steps: [
      {
        key: "personal_lens",
        prompt: "Which personal beliefs, habits, or goals feel most central to who you are?",
        example: "Example: Being steady under stress and staying curious when something is hard.",
        tip: "Optional & private — share only what you are comfortable reflecting on.",
        optional: true,
      },
      {
        key: "relational_lens",
        prompt: "How do you usually show up for teammates, friends, or mentors?",
        example: "Example: Checking in quietly and offering practical help when someone is stuck.",
        tip: "Strong relationships shape how others remember working with you.",
        optional: true,
      },
      {
        key: "social_lens",
        prompt: "How do you want new colleagues or interviewers to experience you?",
        example: "Example: Approachable, prepared, respectful, and honest about what I am still learning.",
        tip: "Focus on behaviours you can control directly.",
        optional: true,
      },
      {
        key: "community_lens",
        prompt: "Which communities, backgrounds, or languages shape your perspective?",
        example: "Example: Growing up bilingual helps me explain ideas clearly to diverse teams.",
        tip: "Optional & private — your background can be a genuine strength.",
        optional: true,
      },
    ],
  },
  {
    id: "professional-presence",
    order: 5,
    title: "Professional Presence",
    subtitle: "Build habits of clarity, reliability, active listening, and calm confidence.",
    area: "brand",
    estimatedMinutes: 5,
    sensitive: false,
    steps: [
      {
        key: "confidence_situation",
        prompt: "In which professional situation do you feel most hesitant right now?",
        example: "Example: Speaking up in group discussions or answering unexpected interview questions.",
        tip: "Naming the exact situation makes it much easier to practise.",
      },
      {
        key: "reliability_habit",
        prompt: "How consistently do you follow through on promises, deadlines, and preparation?",
        example: "Example: I meet deadlines well, though I sometimes rush preparation the night before.",
        tip: "Be candid — your answer stays private.",
      },
      {
        key: "thirty_day_focus",
        prompt: "Pick one presence habit you want to improve over the next 30 days.",
        example: "Example: Preparing 3 bullet points before every meeting or class discussion.",
        tip: "One clear habit beats five vague resolutions.",
      },
    ],
  },
  {
    id: "personal-story",
    order: 6,
    title: "Build Your Personal Story",
    subtitle: "Turn real projects and challenges into short, memorable stories.",
    area: "brand",
    estimatedMinutes: 6,
    sensitive: false,
    steps: [
      {
        key: "situation",
        prompt: "Describe one project, challenge, or mistake that taught you something useful.",
        example: "Example: In a semester group project, our team missed an early milestone.",
        tip: "Everyday student projects make great interview stories.",
      },
      {
        key: "action",
        prompt: "What specific action did YOU take to handle it?",
        example: "Example: I broke the work into smaller tasks and checked in daily with teammates.",
        tip: "Use 'I' for your exact contribution rather than only 'we'.",
      },
      {
        key: "result_lesson",
        prompt: "What happened in the end, and what did you carry forward?",
        example: "Example: We delivered on time, and now I clarify expectations on day one.",
        tip: "A short takeaway makes the story stick with listeners.",
      },
    ],
  },
  {
    id: "elevator-pitch",
    order: 7,
    title: "Elevator Pitch & Networking",
    subtitle: "Craft a natural 30-second introduction and easy conversation starters.",
    area: "brand",
    estimatedMinutes: 6,
    sensitive: false,
    steps: [
      {
        key: "pitch_points",
        prompt: "List 3 facts about you: what you study/do, one project, and what you seek next.",
        example: "Example: CS student, built a task tracker API, looking for a backend internship.",
        tip: "Keep it brief — aim for under 60 seconds spoken aloud.",
      },
      {
        key: "draft_pitch",
        prompt: "Write or speak your 30-second introduction in your own words.",
        example: "Example: 'Hi, I'm a final-year CS student focused on reliable web apps...'",
        tip: "Sound like a real conversation, not a list read off a resume.",
      },
      {
        key: "conversation_starter",
        prompt: "What is one genuine question you could ask someone you meet at an event?",
        example: "Example: 'What kind of problem has your team been enjoying lately?'",
        tip: "Great networkers listen with curiosity.",
        optional: true,
      },
    ],
  },
  {
    id: "create-brand",
    order: 8,
    title: "Create Your Personal Brand",
    subtitle: "Bring your identity together into a clear statement and authentic bio.",
    area: "brand",
    estimatedMinutes: 6,
    sensitive: false,
    steps: [
      {
        key: "current_bio",
        prompt: "Paste or write a short 'before' version of how you introduce yourself today.",
        example: "Example: 'I am a student learning programming and looking for an internship.'",
        tip: "Even two plain sentences are a great starting point.",
      },
      {
        key: "target_audience",
        prompt: "Who do you mainly want your bio to speak to right now?",
        example: "Example: Internship recruiters, hackathon teammates, or mentors.",
        tip: "A clear audience makes your words immediately more relevant.",
      },
      {
        key: "key_proof",
        prompt: "What is 1 real project, skill, or contribution you want people to remember?",
        example: "Example: Designing an accessible student portal with React and Express.",
        tip: "Specific proof builds more trust than buzzwords.",
      },
    ],
  },
  {
    id: "digital-brand",
    order: 9,
    title: "Digital Personal Brand",
    subtitle: "Audit your online presence across five practical reputation measures.",
    area: "brand",
    estimatedMinutes: 5,
    sensitive: false,
    steps: [
      {
        key: "relevance_check",
        prompt: "Does your LinkedIn, GitHub, or portfolio match the roles you want? (Volume & Relevance)",
        example: "Example: My GitHub has recent code, but my LinkedIn headline is still empty.",
        tip: "Search your own name once to see what a recruiter finds first.",
      },
      {
        key: "purity_diversity",
        prompt: "Is there anything outdated to tidy up, or one format to add? (Purity & Diversity)",
        example: "Example: Archive unfinished repos and add a short README explaining each project.",
        tip: "Consistency beats posting constantly.",
      },
      {
        key: "validation_action",
        prompt: "How can you build real credibility online this month? (Validation)",
        example: "Example: Ask a project teammate for feedback or share one clear project write-up.",
        tip: "Real work and thoughtful peer feedback matter most.",
      },
    ],
  },
] as const;

export const BRAND_ACTIVITY_IDS = BRAND_ACTIVITIES.map((a) => a.id);

export function getBrandActivity(id: string): BrandActivityDefinition | undefined {
  return BRAND_ACTIVITIES.find((a) => a.id === id);
}

