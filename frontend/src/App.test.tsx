import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import { GuestOnlyRoute, ProtectedRoute } from "./components/ProtectedRoute";
import { AuthPage } from "./pages/AuthPage";
import { DashboardPage } from "./pages/DashboardPage";
import { LandingPage } from "./pages/LandingPage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { WorkspacePage } from "./pages/WorkspacePage";
import { useCareerStore } from "./store/useCareerStore";
import {
  buildPersonalizedAiPrompt,
  parseImportedProfile,
} from "./utils/onboardingParser";

describe("CareerOS frontend pages", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
    useCareerStore.setState({
      user: null,
      authStatus: "unauthenticated",
      sessionEmail: null,
      profileSaved: false,
      onboardingSkipped: false,
      selectedStartingRole: "",
      activity: [],
    });
  });
  it("renders the Landing page hero, logos, navigation links, 3-step flow, FAQs, and honest question form", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    const header = screen.getByRole("banner");
    const footer = screen.getByRole("contentinfo");
    expect(within(header).getByRole("img", { name: "CareerOS logo" })).toBeInTheDocument();
    expect(within(footer).getByRole("img", { name: "CareerOS logo" })).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: "CareerOS logo" })).toHaveLength(2);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /Don't just choose a career\. Experience it\./i,
    );

    expect(within(header).getByRole("link", { name: "Sign Up" })).toHaveAttribute(
      "href",
      "/auth?mode=signup",
    );
    expect(within(header).getByRole("link", { name: "Go to Dashboard" })).toHaveAttribute(
      "href",
      "/auth?mode=signin",
    );
    expect(within(header).getByRole("link", { name: "Contact Us" })).toHaveAttribute(
      "href",
      "#contact",
    );
    expect(within(footer).getByRole("link", { name: "Contact Us" })).toHaveAttribute(
      "href",
      "#contact",
    );
    expect(within(footer).getByRole("link", { name: "Sign Up" })).toHaveAttribute(
      "href",
      "/auth?mode=signup",
    );
    expect(within(footer).getByRole("link", { name: "Go to Dashboard" })).toHaveAttribute(
      "href",
      "/auth?mode=signin",
    );

    expect(screen.queryByText(/Get Started Free/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Three steps from curiosity to clarity/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /How do I get started\?/i }));
    expect(screen.getByText(/Profile setup is optional/i)).toBeInTheDocument();

    // Validate empty question submission
    fireEvent.click(screen.getByRole("button", { name: /Open Email Draft/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/enter your question/i);

    // Valid submission builds an encoded mailto draft notice without claiming it was sent
    fireEvent.change(screen.getByLabelText(/Your question/i), {
      target: { value: "How do I start with RepoLens?" },
    });
    fireEvent.change(screen.getByLabelText(/Email \(optional\)/i), {
      target: { value: "learner@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Open Email Draft/i }));
    expect(screen.getByRole("status")).toHaveTextContent(/does not send it automatically/i);
    expect(screen.getByRole("link", { name: /Open draft again/i })).toHaveAttribute(
      "href",
      expect.stringContaining("mailto:guptasamridhi242@gmail.com"),
    );
  });

  it("switches between Sign In and Sign Up tabs on /auth and handles server errors honestly", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password." },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(
      <MemoryRouter initialEntries={["/auth?mode=signin"]}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "tester@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "WrongPass1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Invalid email or password.");
    });

    fireEvent.click(screen.getByRole("tab", { name: "Sign Up" }));
    expect(screen.getByRole("heading", { name: "Create your account" })).toBeInTheDocument();
  });

  it("redirects unauthenticated users from protected routes and redirects authenticated users away from /auth", async () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Routes>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route path="/auth" element={<AuthPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    unmount();

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: "u1",
                fullName: "Asha Rao",
                email: "asha@example.com",
                role: "student",
                profileCompleted: true,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: "u1",
                fullName: "Asha Rao",
                role: "student",
                profileCompleted: true,
              },
              profile: {
                careerInterests: [],
                customInterest: "",
                rolesAndCourses: [],
                primaryGoal: "",
                experienceLevel: "",
                skillsCount: 0,
                onboardingStatus: "completed",
                selectedStartingRole: "",
              },
              metrics: {
                enrolledCareerPaths: 0,
                completedSimulations: 0,
                skillsListed: 0,
                communicationSessions: 0,
              },
              activeWork: null,
              recentActivity: [],
              applications: {
                status: "not_implemented",
                activeCount: 0,
                upcomingDeadlines: 0,
                items: [],
              },
              recommendedActions: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    await useCareerStore.getState().checkSession();
    expect(useCareerStore.getState().authStatus).toBe("authenticated");
    expect(useCareerStore.getState().user?.email).toBe("asha@example.com");

    render(
      <MemoryRouter initialEntries={["/auth"]}>
        <Routes>
          <Route
            path="/auth"
            element={
              <GuestOnlyRoute>
                <AuthPage />
              </GuestOnlyRoute>
            }
          />
          <Route path="/dashboard" element={<DashboardPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("heading", { name: /Welcome back, Asha Rao\./i }),
    ).toBeInTheDocument();
  });

  it("keeps user out of logged-out state on network/5xx errors and shows Retry on protected routes", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await useCareerStore.getState().checkSession();
    expect(useCareerStore.getState().authStatus).toBe("error");
    expect(useCareerStore.getState().authError).toBeTruthy();

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Routes>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route path="/auth" element={<AuthPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: /Unable to verify session/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("treats HTTP 401 from /me as unauthenticated and shows loading state while checking session", async () => {
    useCareerStore.setState({ authStatus: "loading", authError: null });
    const { unmount } = render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Routes>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText(/Checking your session/i)).toBeInTheDocument();
    unmount();

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          error: { code: "UNAUTHENTICATED", message: "Authentication required." },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    await useCareerStore.getState().checkSession();
    expect(useCareerStore.getState().authStatus).toBe("unauthenticated");
    expect(useCareerStore.getState().user).toBeNull();
  });

  it("prevents duplicate requests when Sign In submit is double-clicked", async () => {
    let resolveLogin!: (res: Response) => void;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveLogin = resolve;
        }),
    );

    render(
      <MemoryRouter initialEntries={["/auth?mode=signin"]}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "double@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Password1" },
    });

    const btn = screen.getByRole("button", { name: "Sign In" });
    fireEvent.click(btn);
    fireEvent.click(btn);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    resolveLogin(
      new Response(
        JSON.stringify({
          success: false,
          error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password." },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Invalid email or password.");
    });
  });

  it("validates AI-pasted onboarding JSON and walks through the guided profile setup modal", async () => {
    const bad = parseImportedProfile("{not valid json}");
    expect(bad.ok).toBe(false);

    const good = parseImportedProfile(
      '{"education":"B.Sc Biology","skills":["Research","Excel"],"workingStyle":["Research and analysis"],"experienceLevel":"some_experience","extraField":"ignored"}',
    );
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect(good.data.education).toBe("B.Sc Biology");
      expect(good.data.skills).toEqual(["Research", "Excel"]);
      expect(good.data.workingStyle).toEqual(["Research and analysis"]);
      expect(good.data.experienceLevel).toBe("some_experience");
      expect(good.ignoredKeys).toEqual(["extraField"]);
    }

    const profileFetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            profile: {
              careerInterests: [],
              customInterest: "",
              rolesAndCourses: [],
              primaryGoal: "",
              experienceLevel: "",
              workingStyle: [],
              skills: [],
              education: "",
              projects: "",
              workExperience: "",
              careerGoals: "",
              selectedStartingRole: "",
              onboardingStatus: "not_started",
            },
            profileCompleted: false,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(
      <MemoryRouter initialEntries={["/onboarding"]}>
        <OnboardingPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(profileFetchSpy).toHaveBeenCalledTimes(1);
    });

    expect(
      await screen.findByRole("heading", { name: /Let's make CareerOS yours\./i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Do this later" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Set up my profile" }));
    expect(
      screen.getByRole("heading", { name: /Import your career profile/i }),
    ).toBeInTheDocument();

    const prompt = buildPersonalizedAiPrompt({ careerInterests: ["Healthcare and Medicine"] });
    expect(prompt).toMatch(/factual career details/i);
    expect(prompt).toContain('"workExperience"');
    expect(prompt).toContain('"rolesAndCourses"');
    expect(prompt).not.toContain("Healthcare and Medicine");

    const deduped = parseImportedProfile(
      '```json\n{"skills":["SQL","sql","React"],"experienceLevel":"beginner"}\n```',
    );
    expect(deduped.ok).toBe(true);
    if (deduped.ok) {
      expect(deduped.data.skills).toEqual(["SQL", "React"]);
      expect(deduped.data.experienceLevel).toBe("beginner");
    }

    const badLevel = parseImportedProfile('{"skills":["SQL"],"experienceLevel":"guru"}');
    expect(badLevel.ok).toBe(false);
    if (!badLevel.ok) {
      expect(badLevel.error).toMatch(/Invalid experienceLevel value/i);
    }

    expect(screen.getByRole("button", { name: /Copy Prompt/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Analyze with Sarvam AI/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Continue Without AI/i }));

    expect(
      screen.getByRole("heading", { name: /Tell us what interests you\./i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Healthcare and Medicine" }));
    fireEvent.click(screen.getByRole("button", { name: "Some Experience" }));
    fireEvent.click(screen.getByRole("button", { name: "Research and analysis" }));
    fireEvent.click(screen.getByRole("button", { name: /Review profile/i }));

    expect(
      screen.getByRole("heading", { name: /Confirm your CareerOS profile/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Create my CareerOS profile/i })).toBeInTheDocument();
  });

  it("renders simplified Dashboard with horizontal nav, 4 workspace tiles, AI Companion, Career Vault, and empty progress", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            user: {
              id: "u1",
              fullName: "Neha Singh",
              role: "student",
              profileCompleted: false,
            },
            profile: {
              careerInterests: [],
              customInterest: "",
              rolesAndCourses: [],
              primaryGoal: "",
              experienceLevel: "",
              skillsCount: 0,
              onboardingStatus: "skipped",
              selectedStartingRole: "",
            },
            metrics: {
              enrolledCareerPaths: 0,
              completedSimulations: 0,
              skillsListed: 0,
              communicationSessions: 0,
            },
            activeWork: null,
            recentActivity: [],
            applications: {
              status: "not_implemented",
              activeCount: 0,
              upcomingDeadlines: 0,
              items: [],
            },
            recommendedActions: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const { unmount } = render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <DashboardPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Welcome back, Neha Singh\./i })).toBeInTheDocument();
    });

    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(nav).getByRole("link", { name: "Career Vault" })).toHaveAttribute(
      "href",
      "/dashboard#vault",
    );
    expect(within(nav).getByRole("link", { name: "Dashboard" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Career Workspace" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "My Progress" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Profile" })).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /Explore careers/i })).toHaveAttribute(
      "href",
      "/workspace?tab=explorer",
    );
    for (const tile of [
      "Career Explorer",
      "Job Simulator",
      "SpeakFlow",
      "RepoLens",
    ]) {
      expect(screen.getByRole("heading", { name: tile })).toBeInTheDocument();
    }
    expect(screen.queryByRole("heading", { name: "Debate Arena" })).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Meet your CareerOS AI Companion/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Career Vault" })).toBeInTheDocument();
    expect(screen.getByText("Voice-first AI Companion across 11 Indian languages")).toBeInTheDocument();
    expect(screen.getByText("Resumes, certificates and project documents")).toBeInTheDocument();
    expect(screen.getAllByText("Coming soon")).toHaveLength(1);
    expect(screen.queryByText("Live")).not.toBeInTheDocument();
    expect(screen.queryByText("Preview")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open Companion/i })).toHaveAttribute(
      "href",
      "/companion",
    );
    expect(screen.queryByText(/Sarvam/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Mayura/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/backend storage/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(/Your career journey starts here\. Complete your first experience/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Application Tracker/i)).not.toBeInTheDocument();
    expect(screen.getByText("Complete profile")).toBeInTheDocument();
    unmount();

    // When a career is already chosen, primary button reads "Open your simulation"
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            user: {
              id: "u1",
              fullName: "Neha Singh",
              role: "student",
              profileCompleted: true,
            },
            profile: {
              careerInterests: [],
              customInterest: "",
              rolesAndCourses: [],
              primaryGoal: "",
              experienceLevel: "",
              skillsCount: 0,
              onboardingStatus: "completed",
              selectedStartingRole: "registered-nurse",
            },
            metrics: {
              enrolledCareerPaths: 0,
              completedSimulations: 0,
              skillsListed: 0,
              communicationSessions: 0,
            },
            activeWork: null,
            recentActivity: [],
            applications: {
              status: "not_implemented",
              activeCount: 0,
              upcomingDeadlines: 0,
              items: [],
            },
            recommendedActions: [],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("link", { name: /Open your simulation/i }),
    ).toHaveAttribute("href", "/workspace?tab=simulator");
  });

  it("renders four Career Workspace tabs, uses top nav, keeps ?tab=debate working, and loads Career Explorer", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/v1/jobs")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              jobs: [],
              facets: { companies: [], locations: [] },
              pagination: { page: 1, limit: 6, total: 0, totalPages: 1 },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/v1/careers/skill-suggestions")) {
        return new Response(
          JSON.stringify({ success: true, data: { skills: ["Triage"] } }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            careers: [
              {
                id: "c1",
                slug: "registered-nurse",
                title: "Registered Nurse",
                industry: "Healthcare",
                description: "Deliver direct patient care.",
                responsibilities: ["Assess patient vitals"],
                requiredSkills: ["Triage"],
                competencies: ["Empathy"],
                experienceLevel: "all",
                workEnvironment: "Hospitals and clinics",
                typicalRoles: ["Staff Nurse"],
                dayInLife: "Receive shift handover.",
              },
            ],
            industries: ["Healthcare", "Technology"],
            pagination: { page: 1, limit: 6, total: 1, totalPages: 1 },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={["/workspace"]}>
        <WorkspacePage />
      </MemoryRouter>,
    );

    expect(screen.getByRole("navigation", { name: "Main navigation" })).toBeInTheDocument();
    for (const label of [
      "Career Explorer",
      "Job Simulator",
      "SpeakFlow",
      "RepoLens",
    ]) {
      expect(screen.getByRole("tab", { name: label })).toBeInTheDocument();
    }
    expect(screen.queryByRole("tab", { name: "Debate Arena" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Explore catalogue" }));
    expect(await screen.findByRole("heading", { name: "Registered Nurse" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Healthcare" })).toBeInTheDocument();
    unmount();

    // Legacy ?tab=debate link opens SpeakFlow directly on Debate with single side menu
    render(
      <MemoryRouter initialEntries={["/workspace?tab=debate"]}>
        <WorkspacePage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("tab", { name: "SpeakFlow" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(await screen.findByRole("tab", { name: "Debate" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    for (const label of ["Rehearse", "Debate", "Dictionary", "History"]) {
      expect(screen.getByRole("tab", { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole("heading", { name: "Debate the AI" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Live Rooms" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("heading", { name: "Debate the AI" }));
    expect(screen.getByRole("button", { name: /^Continue$/i })).toBeInTheDocument();
  });

  it("renders Help me choose in Career Explorer, keeps answers on failure, and shows matched/missing skills", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/v1/careers/guide/latest")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              latest: null,
              missingQuestions: ["interests", "skills"],
              profileSkills: [],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/v1/careers/guide/recommend")) {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "AI_TIMEOUT",
              message: "The career guide took too long to respond.",
            },
          }),
          { status: 504, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            careers: [],
            industries: [],
            pagination: { page: 1, limit: 6, total: 0, totalPages: 1 },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={["/workspace?tab=explorer"]}>
        <WorkspacePage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", { name: /Explore roles that fit your strengths\./i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Discover where your skills can take you\./i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Saved \(0\)/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Help me choose" }));
    fireEvent.click(screen.getByRole("button", { name: "Start guide" }));
    const interestsInput = await screen.findByLabelText(/Which fields or topics interest you most\?/i);
    const skillsInput = screen.getByLabelText(/Which skills do you already have/i);

    fireEvent.change(interestsInput, { target: { value: "Software and APIs" } });
    fireEvent.change(skillsInput, { target: { value: "TypeScript, REST APIs" } });
    fireEvent.click(screen.getByRole("button", { name: "Find matching roles" }));

    expect(
      await screen.findByText(/The career guide took too long to respond\./i),
    ).toBeInTheDocument();
    // Answers remain intact after failure
    expect(interestsInput).toHaveValue("Software and APIs");
    expect(skillsInput).toHaveValue("TypeScript, REST APIs");
    unmount();

    // Render saved recommendation with You list / To build counts and tab headline check
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/v1/careers/guide/latest")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              latest: {
                id: "rec-1",
                status: "matched",
                summary: "One strong match found.",
                answers: { interests: "APIs", skills: "TypeScript" },
                createdAt: new Date().toISOString(),
                recommendations: [
                  {
                    slug: "software-engineer",
                    title: "Software Engineer",
                    industry: "Technology",
                    fitType: "next_step",
                    whyItFits: "Builds directly on your TypeScript foundation.",
                    youListSkills: ["TypeScript", "REST APIs"],
                    toBuildSkills: ["Data Structures", "Git", "Testing"],
                    matchedCount: 2,
                    totalSkills: 5,
                    isAvailable: true,
                  },
                ],
              },
              missingQuestions: [],
              profileSkills: ["TypeScript", "REST APIs"],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            careers: [],
            industries: [],
            pagination: { page: 1, limit: 6, total: 0, totalPages: 1 },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    render(
      <MemoryRouter initialEntries={["/workspace?tab=explorer"]}>
        <WorkspacePage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Help me choose" }));
    expect(await screen.findByText("2 of 5 skills")).toBeInTheDocument();
    expect(screen.getByText("You list")).toBeInTheDocument();
    expect(screen.getByText("To build")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open in Simulator/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "RepoLens" }));
    expect(
      screen.getByRole("heading", { name: /Understand your GitHub projects clearly\./i }),
    ).toBeInTheDocument();
  });

  it("preserves all 11 footer links and lets guests run Role Match and see sign-in prompt on Save", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/v1/jobs")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              jobs: [],
              facets: { companies: [], locations: [] },
              pagination: { page: 1, limit: 6, total: 0, totalPages: 1 },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/v1/careers/skill-suggestions")) {
        return new Response(
          JSON.stringify({ success: true, data: { skills: ["React", "TypeScript"] } }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/v1/careers/role-match")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              ephemeralSessionId: "eph-1",
              candidateProfile: {
                skills: ["React", "TypeScript"],
                experienceLevel: "entry",
                yearsExperience: 0,
              },
              results: [
                {
                  slug: "software-engineer",
                  title: "Software Engineer",
                  industry: "Technology",
                  description: "Build web apps.",
                  experienceLevel: "entry",
                  workEnvironment: "Hybrid",
                  dayInLife: "Code and review.",
                  fitTier: "Strong Fit",
                  oneLineReason: "Strong Fit: 2 of 2 core skills match your profile.",
                  skillsYouBring: ["React", "TypeScript"],
                  transferableSkills: [],
                  importantGaps: [],
                  skillsToGrowInto: ["Testing"],
                  experienceNote: "Matches entry-level expectations.",
                  semanticMode: "deterministic_fallback",
                },
              ],
              hasStrongMatches: true,
              embeddingUsed: false,
              notice: null,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            careers: [],
            industries: [],
            pagination: { page: 1, limit: 6, total: 0, totalPages: 1 },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    render(
      <MemoryRouter initialEntries={["/workspace"]}>
        <WorkspacePage />
      </MemoryRouter>,
    );

    const footerNav = screen.getByRole("navigation", { name: "Footer links" });
    for (const label of [
      "Connect with Us",
      "About Us",
      "Career Explorer",
      "Home",
      "Credits",
      "Help Center",
      "Summons Notices",
      "Report Issues",
      "Privacy Policy",
      "Terms and Conditions",
      "Trust & Safety",
    ]) {
      expect(within(footerNav).getByRole("link", { name: label })).toBeInTheDocument();
    }

    fireEvent.click(screen.getByRole("button", { name: "Find My Career Match" }));
    fireEvent.click(await screen.findByRole("button", { name: "+ React" }));
    fireEvent.click(screen.getByRole("button", { name: "Review profile" }));
    fireEvent.click(screen.getByRole("button", { name: "Find Matching Careers" }));

    expect(await screen.findByText("Strong Fit")).toBeInTheDocument();
    expect(screen.getByText("Skills You Bring")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save Career" }));
    expect(
      await screen.findByText(/Sign in to save careers and revisit your recommendations/i),
    ).toBeInTheDocument();
  });

  it("handles Job Simulator empty, legacy non-slug, and no-tasks states without showing another role's task", async () => {
    // 1. No choice saved
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            profile: { selectedStartingRole: "" },
            profileCompleted: false,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const { unmount } = render(
      <MemoryRouter initialEntries={["/workspace?tab=simulator"]}>
        <WorkspacePage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole("heading", { name: "No career selected yet" })).toBeInTheDocument();
    unmount();

    // 2. Legacy non-slug value
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            profile: { selectedStartingRole: "Software Engineer" },
            profileCompleted: true,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const { unmount: unmount2 } = render(
      <MemoryRouter initialEntries={["/workspace?tab=simulator"]}>
        <WorkspacePage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole("heading", { name: "Career unavailable" })).toBeInTheDocument();
    unmount2();

    // 3. Valid career with no simulation tasks yet
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              profile: { selectedStartingRole: "registered-nurse" },
              profileCompleted: true,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              career: {
                id: "c1",
                slug: "registered-nurse",
                title: "Registered Nurse",
                industry: "Healthcare",
                description: "Deliver patient care.",
                responsibilities: [],
                requiredSkills: [],
                competencies: [],
                experienceLevel: "all",
                workEnvironment: "Hospital",
                typicalRoles: [],
                dayInLife: "Rounds",
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    render(
      <MemoryRouter initialEntries={["/workspace?tab=simulator"]}>
        <WorkspacePage />
      </MemoryRouter>,
    );
    expect(
      await screen.findByText(/No simulation tasks are available for Registered Nurse yet\./i),
    ).toBeInTheDocument();
  });
});
