import { describe, expect, it } from "vitest";
import {
  CAREEROS_CONTACT_EMAIL,
  bugReportMailto,
  buildMailtoUrl,
  generalEnquiryMailto,
  helpRequestMailto,
  userQuestionMailto,
} from "./contactEmail";

describe("contactEmail helpers", () => {
  it("encodes subject and body using %20 instead of +", () => {
    const url = buildMailtoUrl("CareerOS - Test & Demo", "Line 1\nLine 2");
    expect(url).toContain(`mailto:${CAREEROS_CONTACT_EMAIL}?`);
    expect(url).toContain("subject=CareerOS%20-%20Test%20%26%20Demo");
    expect(url).toContain("body=Line%201%0ALine%202");
    expect(url).not.toContain("+");
  });

  it("builds general enquiry, help request, and bug report mailto links", () => {
    expect(generalEnquiryMailto()).toContain("subject=CareerOS%20-%20General%20Enquiry");
    expect(helpRequestMailto()).toContain("subject=CareerOS%20-%20Help%20Request");
    const bug = bugReportMailto("/companion");
    expect(bug).toContain("subject=CareerOS%20-%20Bug%20Report");
    expect(decodeURIComponent(bug)).toContain("Page / URL: /companion");
  });

  it("builds user question mailto with and without optional email", () => {
    const withoutEmail = decodeURIComponent(userQuestionMailto("How does RepoLens work?"));
    expect(withoutEmail).toContain("subject=CareerOS - User Question");
    expect(withoutEmail).toContain("How does RepoLens work?");
    expect(withoutEmail).not.toContain("Reply-to email:");

    const withEmail = decodeURIComponent(
      userQuestionMailto("How do I export slides?", "student@example.com"),
    );
    expect(withEmail).toContain("How do I export slides?");
    expect(withEmail).toContain("Reply-to email: student@example.com");
  });
});

