export const CAREEROS_CONTACT_EMAIL = "guptasamridhi242@gmail.com";

export function buildMailtoUrl(subject: string, body?: string): string {
  const params = new URLSearchParams();
  params.set("subject", subject);
  if (body && body.trim().length > 0) {
    params.set("body", body);
  }
  // URLSearchParams encodes spaces as "+"; mailto clients expect "%20".
  const query = params.toString().replace(/\+/g, "%20");
  return `mailto:${CAREEROS_CONTACT_EMAIL}?${query}`;
}

export function generalEnquiryMailto(): string {
  return buildMailtoUrl(
    "CareerOS - General Enquiry",
    "Hi CareerOS team,\n\nI have a question or enquiry:\n\n",
  );
}

export function helpRequestMailto(): string {
  return buildMailtoUrl(
    "CareerOS - Help Request",
    "Hi CareerOS team,\n\nHere is what I need help with:\n\n",
  );
}

export function bugReportMailto(pagePath?: string): string {
  const pageLine = pagePath ? `Page / URL: ${pagePath}\n` : "Page / URL: \n";
  return buildMailtoUrl(
    "CareerOS - Bug Report",
    `Hi CareerOS team,\n\n${pageLine}What happened:\n\nSteps to reproduce:\n\n`,
  );
}

export function userQuestionMailto(question: string, userEmail?: string): string {
  const cleanQuestion = question.trim();
  const cleanEmail = (userEmail ?? "").trim();
  const lines = [
    "Hi CareerOS team,",
    "",
    "Question:",
    cleanQuestion,
    ...(cleanEmail ? ["", `Reply-to email: ${cleanEmail}`] : []),
    "",
  ];
  return buildMailtoUrl("CareerOS - User Question", lines.join("\n"));
}

