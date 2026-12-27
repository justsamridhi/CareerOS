export type CurriculumAreaId =
  | "know_yourself"
  | "personal_brand"
  | "communication"
  | "emotional_intelligence"
  | "real_world_practice";

export type CurriculumDifficulty = "starter" | "intermediate" | "applied";

export interface CurriculumArea {
  id: CurriculumAreaId;
  order: number;
  title: string;
  description: string;
}

export interface CurriculumExercise {
  id: string;
  areaId: CurriculumAreaId;
  title: string;
  description: string;
  learningObjective: string;
  difficulty: CurriculumDifficulty;
  estimatedMinutes: number;
  /** True when the exercise stores optional, private self-reflection notes. */
  sensitive: boolean;
  explanation: string;
  example: string;
  reflectionPrompts: readonly string[];
  practiceInstructions: string;
  feedbackCriteria: readonly string[];
  retryActivity: string;
}

export const CURRICULUM_AREAS: readonly CurriculumArea[] = [
  {
    id: "know_yourself",
    order: 1,
    title: "Know Yourself",
    description: "Identity, strengths, values, passions, purpose, and calm self-awareness.",
  },
  {
    id: "personal_brand",
    order: 2,
    title: "Build Your Personal Brand",
    description: "Elevator pitch, branded bio, online reputation, and networking clarity.",
  },
  {
    id: "communication",
    order: 3,
    title: "Communication Skills",
    description: "Constructive feedback, active listening, questioning, and clear storytelling.",
  },
  {
    id: "emotional_intelligence",
    order: 4,
    title: "Emotional Intelligence",
    description: "Stress triggers, pause habits, empathy, and conflict resolution styles.",
  },
  {
    id: "real_world_practice",
    order: 5,
    title: "Real-World Practice",
    description: "Realistic interviews, workplace conversations, and collaborative roleplays.",
  },
] as const;

/**
 * 15 original interactive exercises across the 5 approved learning areas.
 * Inspired by the Document -> Distil -> Validate framework and conceptual identity
 * orientations. Contains zero copied PDF pages, personal answers, or copyrighted items.
 */
export const CURRICULUM_EXERCISES: readonly CurriculumExercise[] = [
  // 1. Know Yourself (4)
  {
    id: "four-lenses-identity",
    areaId: "know_yourself",
    title: "Four Lenses of Identity",
    description: "Reflect privately on personal, relational, social, and community aspects of yourself.",
    learningObjective: "Articulate what shapes your decisions across personal values, relationships, and community.",
    difficulty: "starter",
    estimatedMinutes: 6,
    sensitive: true,
    explanation: "People draw meaning from four complementary lenses: personal beliefs, close relationships, how others experience them, and shared communities.",
    example: "Growing up bilingual helps me explain technical ideas simply to diverse classmates.",
    reflectionPrompts: [
      "Which personal habits or goals feel most central to you right now?",
      "How do you usually show up for teammates or friends?",
      "How do you want new colleagues to experience working with you?",
    ],
    practiceInstructions: "Share a brief 45-60 second spoken or written snapshot covering the lenses you are comfortable discussing.",
    feedbackCriteria: ["Authenticity", "Specificity", "Self-awareness"],
    retryActivity: "Repeat in 20 seconds focusing on just one professional strength shaped by your background.",
  },
  {
    id: "super-skills-map",
    areaId: "know_yourself",
    title: "Super Skills & Energy Map",
    description: "Separate skills that energise you from ones that drain you, and pick your top strengths.",
    learningObjective: "Identify 3-5 motivating strengths and 1 realistic skill to develop next.",
    difficulty: "starter",
    estimatedMinutes: 6,
    sensitive: false,
    explanation: "Being good at something is different from enjoying it every day. Knowing both protects you from burnout.",
    example: "I enjoy breaking messy problems into clear backend steps more than polishing slide layouts for hours.",
    reflectionPrompts: [
      "Which strengths do others regularly thank you for?",
      "Which tasks make time fly because you genuinely enjoy them?",
      "Which skill feels draining when done every day?",
    ],
    practiceInstructions: "Explain your top 3 motivating skills aloud with one real student or work example.",
    feedbackCriteria: ["Clarity", "Evidence from real experience", "Focus"],
    retryActivity: "Record one tighter version aimed at a recruiter in 30 seconds.",
  },
  {
    id: "values-compass",
    areaId: "know_yourself",
    title: "Values Compass",
    description: "Choose your top values, define what they mean to you, and check your daily alignment.",
    learningObjective: "Define 3-5 personal values in your own words and link one to a concrete habit.",
    difficulty: "starter",
    estimatedMinutes: 7,
    sensitive: true,
    explanation: "Two people can pick the same value word for very different reasons. Defining it personally makes it useful for decisions.",
    example: "To me, 'growth' means building small real projects consistently rather than only watching tutorials.",
    reflectionPrompts: [
      "Which 3-5 values guide your decisions most strongly?",
      "What does your #1 value mean in one plain sentence?",
      "Where do you feel out of alignment right now?",
    ],
    practiceInstructions: "State your top value, your personal definition, and one small action you will test this week.",
    feedbackCriteria: ["Personal specificity", "Alignment clarity", "Actionability"],
    retryActivity: "Practise explaining how that value guided one past decision.",
  },
  {
    id: "passions-future-vision",
    areaId: "know_yourself",
    title: "Passions & Future Vision",
    description: "Connect recurring interests to a practical 3-5 year active-voice direction.",
    learningObjective: "Formulate a realistic first-person career direction linking interests with contribution.",
    difficulty: "intermediate",
    estimatedMinutes: 7,
    sensitive: true,
    explanation: "Purpose becomes clear when you look for patterns across what excites you, what you learn, and whom you want to help.",
    example: "I enjoy combining clean software design with helping beginners feel confident using technology.",
    reflectionPrompts: [
      "What recurring theme shows up across your favourite activities?",
      "How do your current studies or work connect to that theme?",
      "What small impact would make you proud 3 years from now?",
    ],
    practiceInstructions: "Describe your future direction aloud in first person ('I am...', 'I want to...', 'I will...').",
    feedbackCriteria: ["Coherence", "Realism", "Active-voice clarity"],
    retryActivity: "Shorten your vision into two memorable sentences.",
  },

  // 2. Build Your Personal Brand (4)
  {
    id: "elevator-pitch-30s",
    areaId: "personal_brand",
    title: "Your 30-Second Elevator Pitch",
    description: "Combine values, focus, proof, and next step into a natural introduction.",
    learningObjective: "Deliver a brief, authentic 30-second introduction suitable for interviews or events.",
    difficulty: "starter",
    estimatedMinutes: 5,
    sensitive: false,
    explanation: "A strong pitch is brief, easy to understand, relevant, differentiated, and authentic—never a rushed resume dump.",
    example: "Hi, I'm a CS student focused on reliable APIs. I built a task tracker for campus teams and I'm looking for a backend internship.",
    reflectionPrompts: [
      "Who are you and what problem domain interests you?",
      "What one real project or skill proves your focus?",
      "What opportunity or conversation are you seeking next?",
    ],
    practiceInstructions: "Speak your introduction in 30 seconds or less as if meeting a hiring manager.",
    feedbackCriteria: ["Brevity", "Clarity", "Authenticity", "Clear next step"],
    retryActivity: "Try a second version tailored for a casual hackathon teammate.",
  },
  {
    id: "branded-bio-builder",
    areaId: "personal_brand",
    title: "Branded Bio Builder",
    description: "Transform a plain chronological bio into a memorable story-driven profile.",
    learningObjective: "Rewrite a factual bio to highlight strengths, proof, and audience relevance.",
    difficulty: "intermediate",
    estimatedMinutes: 6,
    sensitive: false,
    explanation: "A resume lists what you did chronologically; a branded bio shows how you think and what others can expect from working with you.",
    example: "Replace 'learning programming' with a concrete project outcome and the kind of problems you care about.",
    reflectionPrompts: [
      "What does your current plain bio say today?",
      "Who will read this bio first (recruiters, mentors, peers)?",
      "Which real contribution backs up your core strength?",
    ],
    practiceInstructions: "Draft or speak your improved 3-4 sentence bio grounded only in real experiences.",
    feedbackCriteria: ["Audience fit", "Specific proof", "Readable flow"],
    retryActivity: "Compress the bio into a 1-sentence LinkedIn headline.",
  },
  {
    id: "online-id-audit",
    areaId: "personal_brand",
    title: "Online ID Audit",
    description: "Review your digital reputation across Volume, Relevance, Purity, Diversity, and Validation.",
    learningObjective: "Prioritise 2 practical updates to align your online profiles with your target roles.",
    difficulty: "starter",
    estimatedMinutes: 5,
    sensitive: false,
    explanation: "Online credibility comes from consistent relevance, tidying outdated clutter, showing real work, and earning genuine peer validation.",
    example: "Add concise READMEs to your top GitHub repos and align your LinkedIn summary with your target role.",
    reflectionPrompts: [
      "When someone searches your name, what relevant work appears first?",
      "What outdated or inconsistent detail should you clean up?",
      "What is one realistic way to show real credibility this month?",
    ],
    practiceInstructions: "State your top 2 online-presence priorities and exact completion dates.",
    feedbackCriteria: ["Specificity", "Relevance to goals", "Feasibility"],
    retryActivity: "Draft one short project-update post describing something you actually built.",
  },
  {
    id: "networking-starters",
    areaId: "personal_brand",
    title: "Networking Starters",
    description: "Practise natural, prepared conversation starters and curious follow-ups.",
    learningObjective: "Initiate and sustain a respectful professional conversation without rambling.",
    difficulty: "intermediate",
    estimatedMinutes: 5,
    sensitive: false,
    explanation: "Great networking starts with genuine curiosity about the other person's work, not rushing to pitch yourself.",
    example: "I noticed your team ships developer tools—what kind of problem has been most interesting lately?",
    reflectionPrompts: [
      "Which role or industry are you curious to learn more about?",
      "What 2 genuine questions could you ask someone in that role?",
      "How will you follow up politely after the conversation?",
    ],
    practiceInstructions: "Practise greeting a mentor aloud, asking one open question, and responding naturally.",
    feedbackCriteria: ["Warmth", "Curiosity", "Conciseness"],
    retryActivity: "Practise writing a 2-sentence thank-you follow-up note.",
  },

  // 3. Communication Skills (4)
  {
    id: "clear-feedback",
    areaId: "communication",
    title: "Clear Feedback (Give & Receive)",
    description: "Practise giving specific, respectful feedback and receiving critique without defensiveness.",
    learningObjective: "Deliver observation-based feedback and respond calmly to constructive criticism.",
    difficulty: "intermediate",
    estimatedMinutes: 6,
    sensitive: false,
    explanation: "Helpful feedback focuses on specific actions and impact rather than judging someone's personality.",
    example: "When the demo notes arrived late, we had less time to rehearse. Could we share drafts a day earlier next time?",
    reflectionPrompts: [
      "What is one recent situation where feedback felt awkward to give or receive?",
      "What specific behaviour—not personality trait—mattered most?",
    ],
    practiceInstructions: "Respond aloud to a manager or teammate sharing critical feedback about a missed detail.",
    feedbackCriteria: ["Respectful tone", "Specificity", "Non-defensive listening", "Clear next step"],
    retryActivity: "Switch sides and practise giving polite feedback to a teammate.",
  },
  {
    id: "active-listening-drill",
    areaId: "communication",
    title: "Active Listening Drill",
    description: "Paraphrase the speaker's core concern and ask one clarifying question before answering.",
    learningObjective: "Demonstrate understanding accurately before jumping to advice or defence.",
    difficulty: "starter",
    estimatedMinutes: 5,
    sensitive: false,
    explanation: "Repeating the meaning in your own words proves you heard the person and reduces misunderstandings fast.",
    example: "It sounds like the main worry isn't the feature design, it's whether we can finish testing before Friday—did I catch that right?",
    reflectionPrompts: [
      "Do you usually rush to offer solutions before checking you understood?",
      "What phrase helps you pause and confirm someone's point naturally?",
    ],
    practiceInstructions: "Listen to or read the scenario, paraphrase the core concern, and ask one clarifying question.",
    feedbackCriteria: ["Accurate paraphrase", "Empathy", "Clarifying question"],
    retryActivity: "Try paraphrasing in half as many words while staying warm.",
  },
  {
    id: "blooms-questions",
    areaId: "communication",
    title: "Ask Better Questions (Bloom's Taxonomy)",
    description: "Practise all six cognitive levels: Remember, Understand, Apply, Analyse, Evaluate, and Create.",
    learningObjective: "Move deliberately across all six Bloom's levels to ask sharper questions and give deeper answers.",
    difficulty: "intermediate",
    estimatedMinutes: 7,
    sensitive: false,
    explanation: "Six levels build upward: 1) Remember (recall facts), 2) Understand (explain in your own words), 3) Apply (use in a real scenario), 4) Analyse (compare parts or trade-offs), 5) Evaluate (judge with criteria), 6) Create (propose a new design or plan).",
    example: "Remember: 'What stack do you use?' → Apply: 'How would you handle a spike in traffic?' → Analyse: 'What trade-off drove SQL over NoSQL?' → Evaluate: 'How do you measure if a feature succeeded?' → Create: 'How would you redesign onboarding for first-time users?'",
    reflectionPrompts: [
      "Remember & Understand: What key fact about a project or role can you explain simply in one sentence?",
      "Apply & Analyse: What real problem did it solve, and what trade-off mattered most?",
      "Evaluate & Create: How would you judge success, and what new improvement would you propose next?",
    ],
    practiceInstructions: "Write one short question or talking point for at least 3 higher levels (Apply, Analyse, Evaluate, or Create) tailored to an interview or team meeting.",
    feedbackCriteria: ["Covers distinct Bloom's levels", "Moves beyond basic recall", "Clarity & relevance"],
    retryActivity: "Try writing one 'Evaluate' and one 'Create' question specifically for your next interview.",
  },
  {
    id: "burger-model-feedback",
    areaId: "communication",
    title: "Burger Model (Constructive Feedback)",
    description: "Wrap actionable critique between genuine appreciation and encouraging next steps.",
    learningObjective: "Deliver balanced, respectful constructive feedback using the 3-layer Burger structure.",
    difficulty: "starter",
    estimatedMinutes: 5,
    sensitive: false,
    explanation: "The Burger Model pairs specific positive recognition (top bun), one clear improvement point tied to behaviour (filling), and supportive confidence in the next step (bottom bun).",
    example: "Your slides were super clear (top). The demo skipped error handling—let's add one fallback example (filling). I know your final walkthrough will land well (bottom).",
    reflectionPrompts: [
      "What genuine strength will you acknowledge first?",
      "What single specific behaviour needs improvement?",
      "What supportive closing note will leave the listener motivated?",
    ],
    practiceInstructions: "Write or deliver constructive feedback to a teammate about a rushed project section using all three layers.",
    feedbackCriteria: ["Genuine top bun", "Specific non-personal critique", "Supportive closing", "Clarity"],
    retryActivity: "Tighten your feedback into three concise spoken sentences.",
  },
  {
    id: "storytelling-structure",
    areaId: "communication",
    title: "Storytelling Structure",
    description: "Turn dry resume bullet points into crisp Situation-Action-Result stories.",
    learningObjective: "Deliver a structured 60-second story highlighting your personal action and lesson learned.",
    difficulty: "intermediate",
    estimatedMinutes: 6,
    sensitive: false,
    explanation: "Listeners remember a short story with a real obstacle, your specific choice, and the takeaway far better than abstract claims.",
    example: "Our API timed out during testing (situation). I added request timeouts and scoped parsers (action). Errors dropped and I learned to measure payload sizes early (result).",
    reflectionPrompts: [
      "What small challenge or project outcome are you proud of?",
      "What exact action did YOU take rather than only the team?",
      "What did you learn for next time?",
    ],
    practiceInstructions: "Tell your 60-second story aloud with a clear beginning, personal action, and takeaway.",
    feedbackCriteria: ["Structure", "Personal ownership", "Takeaway clarity"],
    retryActivity: "Retell the same story in 30 seconds without losing the lesson.",
  },

  // 4. Emotional Intelligence (4)
  {
    id: "emotional-awareness",
    areaId: "emotional_intelligence",
    title: "Emotional Awareness",
    description: "Notice what you feel during pressure before choosing how to speak.",
    learningObjective: "Name an emotional trigger clearly and separate facts from immediate assumptions.",
    difficulty: "starter",
    estimatedMinutes: 5,
    sensitive: true,
    explanation: "Naming what feels frustrating or uncertain reduces impulsive replies and helps you communicate calmly with facts.",
    example: "Notice: 'I feel rushed because the scope changed late' instead of reacting with 'You never plan properly.'",
    reflectionPrompts: [
      "Recall one recent moment that felt stressful at college or work.",
      "What were the objective facts vs. the emotion you felt?",
    ],
    practiceInstructions: "Describe how you would express that concern calmly using an 'I noticed / I felt / Next step' statement.",
    feedbackCriteria: ["Non-blaming language", "Clarity between fact and feeling", "Calm phrasing"],
    retryActivity: "Rewrite the statement for a senior manager in two polite sentences.",
  },
  {
    id: "empathy-perspective-taking",
    areaId: "emotional_intelligence",
    title: "Empathy & Perspective Taking",
    description: "Understand what another teammate, manager, or customer might be balancing.",
    learningObjective: "Articulate another person's likely constraints before proposing a solution.",
    difficulty: "intermediate",
    estimatedMinutes: 6,
    sensitive: false,
    explanation: "Perspective taking doesn't mean agreeing with everything—it means showing you see the other person's reality before problem solving.",
    example: "I understand you're juggling exams alongside this demo, so let's split the remaining tasks into smaller pieces.",
    reflectionPrompts: [
      "What deadline, worry, or priority might the other person be carrying?",
      "How does acknowledging it change what you say next?",
    ],
    practiceInstructions: "Respond to a teammate who missed a group check-in with empathy and clear accountability.",
    feedbackCriteria: ["Acknowledges other perspective", "Balanced accountability", "Respectful tone"],
    retryActivity: "Practise the same response when addressing an upset project stakeholder.",
  },
  {
    id: "stress-triggers-pause",
    areaId: "emotional_intelligence",
    title: "Stress Triggers & Pause Habit",
    description: "Sort controllable vs. uncontrollable stressors and practise calm buy-time responses.",
    learningObjective: "Recognise a recurring stress trigger and use a calm response phrase under pressure.",
    difficulty: "starter",
    estimatedMinutes: 6,
    sensitive: true,
    explanation: "A two-second pause lets you respond intentionally instead of reacting defensively in tough moments.",
    example: "That's a fair question—let me take a second to structure my answer clearly.",
    reflectionPrompts: [
      "Which recent stressor was inside your control vs. outside your control?",
      "Which simple sentence helps you buy time calmly when caught off guard?",
    ],
    practiceInstructions: "Respond aloud to an unexpected hard question using a brief pause phrase followed by a grounded answer.",
    feedbackCriteria: ["Composure", "Clarity", "Constructive framing"],
    retryActivity: "Pick one 21-day calm habit and state how you'll practise it daily.",
  },
  {
    id: "conflict-style-explorer",
    areaId: "emotional_intelligence",
    title: "Conflict Style Explorer (Thomas-Kilmann)",
    description: "Practise choosing between competing, collaborating, compromising, avoiding, and accommodating.",
    learningObjective: "Match an appropriate conflict-resolution style to a real workplace disagreement.",
    difficulty: "applied",
    estimatedMinutes: 7,
    sensitive: false,
    explanation: "No single conflict style is always best. High-stakes teamwork often benefits from collaborating; urgent low-stakes issues may call for compromising or accommodating.",
    example: "Collaborate when both architecture reliability and delivery speed matter to the team.",
    reflectionPrompts: [
      "Which conflict style do you default to when you disagree with a peer?",
      "When might a different style produce a healthier outcome?",
    ],
    practiceInstructions: "Handle a teammate disagreement aloud by acknowledging their view and proposing a workable path forward.",
    feedbackCriteria: ["Empathy", "Respectful firmness", "Collaboration", "Practical resolution"],
    retryActivity: "Try resolving the same disagreement using a quick compromise under a tight deadline.",
  },

  // 5. Real-World Practice (1)
  {
    id: "interview-workplace-roleplays",
    areaId: "real_world_practice",
    title: "Interview & Workplace Roleplays",
    description: "Practise fact-based and behaviour-based interviews, owning mistakes, and tough conversations.",
    learningObjective: "Respond clearly, honestly, and calmly to realistic high-stakes workplace scenarios.",
    difficulty: "applied",
    estimatedMinutes: 8,
    sensitive: false,
    explanation: "Confidence grows through short realistic rehearsals—practising tough questions aloud before they happen for real.",
    example: "Explain a past mistake by owning your part directly, sharing the fix, and naming the habit you changed.",
    reflectionPrompts: [
      "Which realistic scenario makes you most nervous right now?",
      "What key point do you want the listener to remember from your reply?",
    ],
    practiceInstructions: "Answer the Companion's scenario question aloud as you would in a real interview or meeting.",
    feedbackCriteria: ["Clarity", "Accountability", "Empathy", "Professionalism"],
    retryActivity: "Retry a tougher follow-up scenario (e.g., dissatisfied stakeholder or unexpected interview question).",
  },
] as const;

export function getCurriculumExercise(id: string): CurriculumExercise | undefined {
  return CURRICULUM_EXERCISES.find((item) => item.id === id);
}

