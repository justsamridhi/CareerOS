export type OpportunityType =
  | "full_time"
  | "part_time"
  | "internship"
  | "research_internship"
  | "research_assistant"
  | "research_opportunity"
  | "hackathon"
  | "fellowship"
  | "entry_level"
  | "graduate_program"
  | "other";

export type VerificationStatus =
  | "verified"
  | "unverified"
  | "stale"
  | "expired"
  | "unavailable";

const STALE_AFTER_MS = 48 * 60 * 60 * 1000; // 48 hours

const INDIA_LOCATION_PATTERN =
  /\b(india|bengaluru|bangalore|mumbai|delhi|new delhi|hyderabad|pune|chennai|kolkata|jaipur|noida|gurugram|gurgaon|ahmedabad|chandigarh|indore|kochi|rajasthan|maharashtra|karnataka|telangana|tamil nadu|uttar pradesh|haryana|gujarat|kerala|west bengal|remote\s*[-–—]\s*global|worldwide|anywhere)\b/i;

export function classifyOpportunityType(
  title: string,
  employmentType = "",
  department = "",
): OpportunityType {
  const text = `${title} ${employmentType} ${department}`.toLowerCase();

  if (/\bresearch\s+intern\b|\bresearch\s+internship\b/.test(text)) {
    return "research_internship";
  }
  if (/\bresearch\s+assistant\b/.test(text)) {
    return "research_assistant";
  }
  if (/\bhackathon\b|\bcoding\s+competition\b/.test(text)) {
    return "hackathon";
  }
  if (/\bfellowship\b|\bfellow\b/.test(text)) {
    return "fellowship";
  }
  if (/\bintern\b|\binternship\b/.test(text)) {
    return "internship";
  }
  if (/\bresearch\b/.test(text) && /\b(university|lab|institute|faculty|professor)\b/.test(text)) {
    return "research_opportunity";
  }
  if (/\bgraduate\s+program\b|\bnew\s+grad\b/.test(text)) {
    return "graduate_program";
  }
  if (/\bpart[- ]time\b/.test(text)) {
    return "part_time";
  }
  if (/\bentry[- ]level\b|\bjunior\b|\bassociate\b/.test(text)) {
    return "entry_level";
  }
  if (/\bfull[- ]time\b/.test(text)) {
    return "full_time";
  }
  return "full_time";
}

export function isExplicitlyIndiaEligible(location: string, workMode: string): boolean {
  if (INDIA_LOCATION_PATTERN.test(location)) return true;
  if (workMode === "remote" && !/\b(us only|usa only|uk only|eu only|canada only)\b/i.test(location)) {
    return true;
  }
  return false;
}

export function computeVerificationStatus(params: {
  isActive: boolean;
  deadline: Date | null;
  lastVerifiedAt: Date | null;
  lastSeenAt: Date;
  now?: Date;
}): VerificationStatus {
  const now = params.now ?? new Date();
  if (!params.isActive) return "unavailable";
  if (params.deadline && params.deadline.getTime() < now.getTime()) return "expired";
  if (!params.lastVerifiedAt) return "unverified";
  if (now.getTime() - params.lastSeenAt.getTime() > STALE_AFTER_MS) return "stale";
  return "verified";
}

