import type { ExperienceLevel } from "../services/profileApi";

/**
 * Extensible multi-industry onboarding catalogue.
 * Add new industries, roles, or work-style chips here without redesigning the flow.
 */
export const INDUSTRY_INTERESTS = [
  "Technology",
  "AI and Data",
  "Healthcare and Medicine",
  "Teaching and Education",
  "Finance and Banking",
  "Business and Management",
  "Design and Creative Work",
  "Cybersecurity",
  "Engineering and Skilled Trades",
  "Marketing and Sales",
  "Hospitality and Operations",
  "Still exploring",
] as const;

export const ROLE_AND_COURSE_OPTIONS = [
  "Software Engineering",
  "Full Stack Development",
  "Data Analysis",
  "UI/UX Design",
  "Product Management",
  "Digital Marketing",
  "Financial Analysis",
  "Clinical / Healthcare Basics",
  "Teaching & Curriculum",
  "Recommend something for me",
] as const;

export const EXPERIENCE_LEVELS: ReadonlyArray<{
  id: Exclude<ExperienceLevel, "">;
  label: string;
}> = [
  { id: "beginner", label: "Beginner" },
  { id: "exploring", label: "Exploring" },
  { id: "some_experience", label: "Some Experience" },
  { id: "experienced", label: "Experienced" },
];

export const WORKING_STYLE_OPTIONS = [
  "Working independently",
  "Working in a team",
  "Practical hands-on work",
  "Research and analysis",
  "Creative problem-solving",
  "Structured processes",
  "People-facing work",
  "Focused individual work",
  "Fast-paced environments",
  "Predictable routines",
] as const;

export const ONBOARDING_GOALS = [
  "Discover a suitable career",
  "Experience real workplace tasks",
  "Build practical skills",
  "Prepare for internships and placements",
  "Improve communication and interviews",
  "Explore a career change",
] as const;

