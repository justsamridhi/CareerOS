import type { CareerExperienceLevel } from "../models/CareerRole.js";

export interface CareerSeedItem {
  slug: string;
  title: string;
  industry: string;
  description: string;
  responsibilities: string[];
  requiredSkills: string[];
  competencies: string[];
  experienceLevel: CareerExperienceLevel;
  workEnvironment: string;
  typicalRoles: string[];
  dayInLife: string;
  isActive: boolean;
}

export const CAREER_SEED_DATA: CareerSeedItem[] = [
  {
    slug: "software-engineer",
    title: "Software Engineer",
    industry: "Technology",
    description:
      "Design, build, test, and maintain reliable software systems that power web, mobile, and cloud products.",
    responsibilities: [
      "Write clean, maintainable backend and frontend code",
      "Debug production issues and write automated tests",
      "Collaborate through code reviews and design discussions",
    ],
    requiredSkills: ["TypeScript", "Data Structures", "REST APIs", "Git", "Testing"],
    competencies: ["Structured problem solving", "Technical communication", "Debugging discipline"],
    experienceLevel: "entry",
    workEnvironment: "Remote, hybrid, or office-based collaborative teams",
    typicalRoles: ["Junior Software Engineer", "Backend Developer", "Full Stack Engineer"],
    dayInLife:
      "Start with a brief team stand-up, implement a scoped feature or bug fix, review a teammate's pull request, and verify tests before shipping.",
    isActive: true,
  },
  {
    slug: "full-stack-developer",
    title: "Full Stack Developer",
    industry: "Technology",
    description:
      "Deliver complete product features across responsive user interfaces, server APIs, and database schemas.",
    responsibilities: [
      "Build accessible frontend screens and state flows",
      "Develop validated REST endpoints and authentication",
      "Design database collections, indexes, and queries",
    ],
    requiredSkills: ["React", "Node.js", "TypeScript", "MongoDB", "CSS"],
    competencies: ["End-to-end ownership", "Product thinking", "Prioritisation"],
    experienceLevel: "entry",
    workEnvironment: "Fast-moving product startups and engineering teams",
    typicalRoles: ["MERN Developer", "Product Engineer", "Web Application Developer"],
    dayInLife:
      "Translate a user story into UI components, wire up the API contract, inspect database performance, and polish responsive edge cases.",
    isActive: true,
  },
  {
    slug: "ai-ml-engineer",
    title: "AI / ML Engineer",
    industry: "AI & Data",
    description:
      "Build applied machine learning and LLM-powered workflows with rigorous evaluation and safe guardrails.",
    responsibilities: [
      "Prepare datasets and build reproducible model pipelines",
      "Design structured prompts and validate outputs",
      "Measure accuracy, latency, and failure modes",
    ],
    requiredSkills: ["Python", "SQL", "Machine Learning", "Prompt Engineering", "Evaluation"],
    competencies: ["Analytical rigour", "Experimentation", "Risk awareness"],
    experienceLevel: "mid",
    workEnvironment: "Applied AI teams, research labs, and tech companies",
    typicalRoles: ["Applied AI Engineer", "ML Developer", "NLP Engineer"],
    dayInLife:
      "Analyse error logs from model outputs, refine prompts or feature pipelines, benchmark improvements on an evaluation set, and document trade-offs.",
    isActive: true,
  },
  {
    slug: "data-analyst",
    title: "Data Analyst",
    industry: "AI & Data",
    description:
      "Transform raw operational and customer data into clear insights that guide team decisions.",
    responsibilities: [
      "Clean and query structured datasets using SQL",
      "Build accurate dashboards and cohort analyses",
      "Present actionable findings to non-technical stakeholders",
    ],
    requiredSkills: ["SQL", "Spreadsheets", "Python", "Data Visualisation", "Statistics"],
    competencies: ["Curiosity", "Data storytelling", "Attention to detail"],
    experienceLevel: "entry",
    workEnvironment: "Cross-functional business, product, and analytics teams",
    typicalRoles: ["Business Analyst", "Product Analyst", "BI Analyst"],
    dayInLife:
      "Validate morning metrics, write SQL queries to explain a user drop-off, verify data caveats, and share a crisp two-slide takeaway.",
    isActive: true,
  },
  {
    slug: "cybersecurity-analyst",
    title: "Cybersecurity Analyst",
    industry: "Technology",
    description:
      "Protect applications, networks, and user data by identifying vulnerabilities and responding to incidents.",
    responsibilities: [
      "Audit authentication, APIs, and access controls",
      "Monitor alerts and triage suspicious activity",
      "Document reproducible findings and remediation steps",
    ],
    requiredSkills: ["OWASP Top 10", "Networking", "HTTP Security", "Threat Modeling", "Logging"],
    competencies: ["Calm under pressure", "Skeptical thinking", "Precision"],
    experienceLevel: "entry",
    workEnvironment: "Security operations centres, cloud teams, and consultancies",
    typicalRoles: ["SOC Analyst", "Application Security Engineer", "Security Consultant"],
    dayInLife:
      "Review flagged auth events, inspect a pull request for injection or IDOR risks, and help engineers patch weaknesses clearly.",
    isActive: true,
  },
  {
    slug: "registered-nurse",
    title: "Registered Nurse",
    industry: "Healthcare",
    description:
      "Deliver direct patient care, coordinate treatment plans with clinicians, and advocate for patient safety.",
    responsibilities: [
      "Assess patient vitals, symptoms, and recovery progress",
      "Administer medications and maintain accurate clinical charts",
      "Educate patients and families on ongoing care plans",
    ],
    requiredSkills: ["Patient Assessment", "Clinical Documentation", "Medication Safety", "Triage", "First Aid"],
    competencies: ["Empathy", "Situational awareness", "Clear handoff communication"],
    experienceLevel: "all",
    workEnvironment: "Hospitals, clinics, community health centres, and shift-based teams",
    typicalRoles: ["Staff Nurse", "ER Nurse", "Community Health Nurse"],
    dayInLife:
      "Receive shift handover, prioritise patients by urgency, coordinate rounds with physicians, administer care, and reassure anxious families.",
    isActive: true,
  },
  {
    slug: "public-health-coordinator",
    title: "Public Health Coordinator",
    industry: "Healthcare",
    description:
      "Plan and evaluate community health programmes that improve access, prevention, and wellbeing.",
    responsibilities: [
      "Coordinate awareness campaigns and local health outreach",
      "Track programme participation and outcome indicators",
      "Partner with clinics, NGOs, and municipal teams",
    ],
    requiredSkills: ["Programme Planning", "Survey Analysis", "Health Communication", "Spreadsheets", "Reporting"],
    competencies: ["Cultural sensitivity", "Stakeholder alignment", "Organisation"],
    experienceLevel: "entry",
    workEnvironment: "Hybrid fieldwork with community organisations and agencies",
    typicalRoles: ["Community Health Officer", "Programme Associate", "Health Educator"],
    dayInLife:
      "Check field clinic attendance reports, prepare multilingual outreach materials, coordinate volunteer schedules, and review monthly outcomes.",
    isActive: true,
  },
  {
    slug: "high-school-educator",
    title: "Secondary School Educator",
    industry: "Education",
    description:
      "Design engaging lessons, support diverse learners, and build foundational knowledge and curiosity.",
    responsibilities: [
      "Plan curriculum-aligned lessons and hands-on activities",
      "Assess student understanding and give constructive feedback",
      "Communicate progress clearly with parents and colleagues",
    ],
    requiredSkills: ["Lesson Planning", "Classroom Facilitation", "Assessment Design", "Communication", "EdTech"],
    competencies: ["Patience", "Adaptability", "Mentorship"],
    experienceLevel: "all",
    workEnvironment: "Schools, coaching institutes, and blended learning classrooms",
    typicalRoles: ["Subject Teacher", "Academic Mentor", "Instructional Coach"],
    dayInLife:
      "Deliver interactive classes, adapt explanations for students who need extra support, review assignments, and prep tomorrow's activities.",
    isActive: true,
  },
  {
    slug: "instructional-designer",
    title: "Instructional Designer",
    industry: "Education",
    description:
      "Create structured digital courses, learning journeys, and practical assessments for students and professionals.",
    responsibilities: [
      "Break complex topics into clear learning objectives",
      "Design interactive exercises, rubrics, and guides",
      "Collaborate with subject-matter experts to verify accuracy",
    ],
    requiredSkills: ["Curriculum Design", "Technical Writing", "UX Fundamentals", "Assessment", "Storyboarding"],
    competencies: ["Clarity", "Learner empathy", "Project management"],
    experienceLevel: "entry",
    workEnvironment: "EdTech companies, universities, and corporate L&D teams",
    typicalRoles: ["Curriculum Developer", "Learning Experience Designer", "Content Specialist"],
    dayInLife:
      "Interview a subject expert, outline a modular lesson sequence, draft practice scenarios, and iterate based on learner feedback.",
    isActive: true,
  },
  {
    slug: "financial-analyst",
    title: "Financial Analyst",
    industry: "Finance",
    description:
      "Evaluate business performance, build forecasts, and support budgeting and investment decisions.",
    responsibilities: [
      "Analyse financial statements, variances, and cash flows",
      "Build spreadsheet models and scenario forecasts",
      "Prepare concise summaries for leadership reviews",
    ],
    requiredSkills: ["Financial Modelling", "Excel", "Accounting Basics", "Forecasting", "SQL"],
    competencies: ["Numerical precision", "Commercial judgment", "Integrity"],
    experienceLevel: "entry",
    workEnvironment: "Banks, corporate finance teams, and advisory firms",
    typicalRoles: ["Junior Financial Analyst", "FP&A Associate", "Credit Analyst"],
    dayInLife:
      "Reconcile monthly actuals against budget, update sensitivity assumptions in a model, and draft key risks before a leadership review.",
    isActive: true,
  },
  {
    slug: "hospitality-operations-manager",
    title: "Hospitality Operations Manager",
    industry: "Hospitality",
    description:
      "Lead guest experience, front-office coordination, staffing, and daily service quality across venues.",
    responsibilities: [
      "Oversee daily guest check-ins, service standards, and escalation handling",
      "Coordinate housekeeping, kitchen, and front-desk rosters",
      "Monitor occupancy, feedback scores, and supply budgets",
    ],
    requiredSkills: ["Guest Relations", "Shift Scheduling", "Operations", "Budgeting", "Conflict Resolution"],
    competencies: ["Composure", "Service mindset", "Team leadership"],
    experienceLevel: "mid",
    workEnvironment: "Hotels, resorts, restaurants, and event venues",
    typicalRoles: ["Front Office Manager", "Duty Manager", "Operations Supervisor"],
    dayInLife:
      "Run the morning briefing, inspect service readiness, resolve a guest concern promptly, and balance staffing for evening peak hours.",
    isActive: true,
  },
  {
    slug: "electrical-technician",
    title: "Electrical Technician",
    industry: "Skilled Trades",
    description:
      "Install, inspect, troubleshoot, and maintain residential, commercial, and industrial electrical systems safely.",
    responsibilities: [
      "Read wiring diagrams and install circuits or panels to code",
      "Diagnose faults using diagnostic meters and testing tools",
      "Follow strict lockout/tagout and workplace safety standards",
    ],
    requiredSkills: ["Circuit Diagnostics", "Wiring Diagrams", "Electrical Safety", "Preventive Maintenance", "Code Compliance"],
    competencies: ["Safety-first discipline", "Spatial reasoning", "Practical troubleshooting"],
    experienceLevel: "entry",
    workEnvironment: "Field sites, manufacturing facilities, and construction teams",
    typicalRoles: ["Apprentice Electrician", "Maintenance Technician", "Field Service Tech"],
    dayInLife:
      "Review daily work orders, verify safety gear, trace an intermittent fault on a control panel, test continuity, and log the repair.",
    isActive: true,
  },
  {
    slug: "ui-ux-designer",
    title: "UI / UX Designer",
    industry: "Design",
    description:
      "Craft intuitive, accessible digital products grounded in user research, clear hierarchy, and thoughtful interaction.",
    responsibilities: [
      "Map user journeys and wireframe practical flows",
      "Maintain consistent design systems and typography",
      "Validate prototypes through usability feedback",
    ],
    requiredSkills: ["Figma", "Information Architecture", "Prototyping", "Accessibility", "User Research"],
    competencies: ["Empathy", "Visual craft", "Critique clarity"],
    experienceLevel: "entry",
    workEnvironment: "Product companies, agencies, and remote design teams",
    typicalRoles: ["Product Designer", "UX Researcher", "Interaction Designer"],
    dayInLife:
      "Review usability notes, refine a component flow in Figma, check contrast ratios, and walk engineers through interaction details.",
    isActive: true,
  },
];

