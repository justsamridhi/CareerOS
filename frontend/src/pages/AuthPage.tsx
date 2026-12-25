import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ArrowLeft, Check, Eye, EyeOff, Info, Loader2 } from "lucide-react";
import { z } from "zod";
import { BrandLogo } from "../components/BrandLogo";
import { LiquidGlassBackground } from "../components/LiquidGlassBackground";
import { authApi } from "../services/authApi";
import { useCareerStore } from "../store/useCareerStore";

const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

const signUpSchema = z
  .object({
    fullName: z.string().trim().min(2, "Enter your full name."),
    email: z.string().trim().email("Enter a valid email address."),
    password: z
      .string()
      .min(8, "Use at least 8 characters.")
      .regex(/[A-Z]/, "Include at least one uppercase letter.")
      .regex(/[0-9]/, "Include at least one number."),
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

const forgotSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});

type SignInValues = z.infer<typeof signInSchema>;
type SignUpValues = z.infer<typeof signUpSchema>;
type ForgotValues = z.infer<typeof forgotSchema>;

function getPasswordStrength(value: string): { score: number; label: string; color: string } {
  if (!value) return { score: 0, label: "", color: "bg-[#0B2545]/10" };
  let score = 0;
  if (value.length >= 8) score += 1;
  if (/[A-Z]/.test(value)) score += 1;
  if (/[0-9]/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;

  if (score <= 1) return { score: 1, label: "Weak", color: "bg-amber-500" };
  if (score === 2) return { score: 2, label: "Fair", color: "bg-sky-500" };
  if (score === 3) return { score: 3, label: "Good", color: "bg-[#2E6F9E]" };
  return { score: 4, label: "Strong", color: "bg-[#0B2545]" };
}

export function AuthPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const setAuthenticatedUser = useCareerStore((s) => s.setAuthenticatedUser);

  const initialMode = searchParams.get("mode") === "signup" ? "signup" : "signin";

  const [mode, setMode] = useState<"signin" | "signup">(initialMode);
  const [forgotMode, setForgotMode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const signInForm = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const signUpForm = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { fullName: "", email: "", password: "", confirmPassword: "" },
  });

  const forgotForm = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: "" },
  });

  useEffect(() => {
    const paramMode = searchParams.get("mode");
    if (paramMode === "signup" || paramMode === "signin") {
      setMode(paramMode);
      setForgotMode(false);
    }
  }, [searchParams]);

  const switchMode = (next: "signin" | "signup") => {
    const currentEmail =
      mode === "signin" ? signInForm.getValues("email") : signUpForm.getValues("email");

    if (currentEmail) {
      signInForm.setValue("email", currentEmail);
      signUpForm.setValue("email", currentEmail);
      forgotForm.setValue("email", currentEmail);
    }

    setMode(next);
    setForgotMode(false);
    setServerError(null);
    setNotice(null);
    setShowPassword(false);
    setShowConfirmPassword(false);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("mode", next);
    setSearchParams(nextParams, { replace: true });
  };

  const watchedSignUpPassword = signUpForm.watch("password") ?? "";
  const strength = useMemo(
    () => getPasswordStrength(watchedSignUpPassword),
    [watchedSignUpPassword],
  );

  const requirements = [
    { label: "8+ characters", met: watchedSignUpPassword.length >= 8 },
    { label: "One uppercase", met: /[A-Z]/.test(watchedSignUpPassword) },
    { label: "One number", met: /[0-9]/.test(watchedSignUpPassword) },
  ];

  const handleSignIn = async (values: SignInValues) => {
    if (submitting) return;
    setSubmitting(true);
    setServerError(null);
    setNotice(null);

    const result = await authApi.login({
      email: values.email.trim().toLowerCase(),
      password: values.password,
    });

    if (!result.ok) {
      setServerError(result.message);
      setSubmitting(false);
      return;
    }

    const sessionResult = await authApi.me();
    const activeUser = sessionResult.ok ? sessionResult.data.user : result.data.user;
    setAuthenticatedUser(activeUser);
    setSubmitting(false);
    navigate(activeUser.profileCompleted ? "/dashboard" : "/onboarding", { replace: true });
  };

  const handleSignUp = async (values: SignUpValues) => {
    if (submitting) return;
    setSubmitting(true);
    setServerError(null);
    setNotice(null);

    const result = await authApi.signup({
      fullName: values.fullName.trim(),
      email: values.email.trim().toLowerCase(),
      password: values.password,
    });

    if (!result.ok) {
      setServerError(result.message);
      setSubmitting(false);
      return;
    }

    setAuthenticatedUser(result.data.user);
    setSubmitting(false);
    navigate("/onboarding", { replace: true });
  };

  const handleForgot = (_values: ForgotValues) => {
    setServerError(null);
    setNotice(
      "Password recovery email delivery is not configured yet. If an account exists for that email, recovery instructions will be available once email service is connected.",
    );
  };

  const inputBase =
    "mt-1.5 w-full rounded-xl border border-[#0B2545]/15 bg-white/90 px-3.5 py-2.5 text-sm text-[#1E242B] placeholder:text-[#5A6470]/60 transition-colors focus:border-[#2E6F9E] focus:ring-2 focus:ring-[#2E6F9E]/20 focus:outline-none";

  return (
    <div className="min-h-screen overflow-x-clip bg-[#FAF6F0] text-[#1E242B]">
      <div className="grid min-h-screen lg:grid-cols-[51%_49%]">
        {/* Left deep-navy brand panel with reused interactive dotted spotlight */}
        <section
          aria-label="CareerOS brand introduction"
          className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#071930] via-[#0B2545] to-[#1B4B75] px-6 py-7 text-[#FAF6F0] sm:px-10 sm:py-10 lg:p-14"
        >
          <LiquidGlassBackground variant="dark" scoped />

          <div className="relative z-10 flex items-center justify-between">
            <Link to="/" className="inline-flex items-center gap-2.5 text-[#FAF6F0]">
              <BrandLogo showWordmark={false} />
              <span className="text-lg font-semibold tracking-tight">CareerOS</span>
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#DCEBF5]/85 hover:bg-white/10 hover:text-white lg:hidden"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </Link>
          </div>

          <div className="relative z-10 my-8 max-w-md lg:my-0">
            <h1
              className="text-3xl leading-[1.08] font-medium tracking-tight sm:text-4xl lg:text-5xl"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              Calm, practical preparation for your next role.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-[#DCEBF5]/85 sm:text-base">
              Explore real career paths, practise realistic work, and build confidence in the
              skills employers value.
            </p>
          </div>

          <p className="relative z-10 hidden text-xs leading-relaxed text-[#DCEBF5]/65 lg:block">
            No fake profiles. No public demo credentials. Your workspace starts with you.
          </p>
        </section>

        {/* Right warm-ivory authentication panel */}
        <main className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-14">
          <div className="hero-enter mx-auto w-full max-w-[420px]">
            {!forgotMode ? (
              <>
                <div className="mb-7">
                  <h2 className="text-2xl font-semibold tracking-tight text-[#0B2545]">
                    {mode === "signin" ? "Welcome back" : "Create your account"}
                  </h2>
                  <p className="mt-1.5 text-sm text-[#5A6470]">
                    {mode === "signin"
                      ? "Pick up where your career journey left off."
                      : "Start exploring roles with optional AI-assisted setup."}
                  </p>
                </div>

                {/* Segmented toggle */}
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="mb-7 grid grid-cols-2 rounded-full border border-[#0B2545]/10 bg-[#F3EDE2] p-1"
                >
                  <button
                    role="tab"
                    type="button"
                    aria-selected={mode === "signin"}
                    onClick={() => switchMode("signin")}
                    className={`rounded-full py-2 text-sm font-medium transition-all ${
                      mode === "signin"
                        ? "bg-white text-[#0B2545] shadow-xs"
                        : "text-[#5A6470] hover:text-[#0B2545]"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    role="tab"
                    type="button"
                    aria-selected={mode === "signup"}
                    onClick={() => switchMode("signup")}
                    className={`rounded-full py-2 text-sm font-medium transition-all ${
                      mode === "signup"
                        ? "bg-white text-[#0B2545] shadow-xs"
                        : "text-[#5A6470] hover:text-[#0B2545]"
                    }`}
                  >
                    Sign Up
                  </button>
                </div>

                {mode === "signin" ? (
                  <form
                    onSubmit={signInForm.handleSubmit(handleSignIn)}
                    noValidate
                    className="space-y-4"
                  >
                    <div>
                      <label htmlFor="signin-email" className="block text-sm font-medium text-[#0B2545]">
                        Email address
                      </label>
                      <input
                        id="signin-email"
                        type="email"
                        autoComplete="email"
                        {...signInForm.register("email")}
                        className={inputBase}
                        placeholder="you@example.com"
                      />
                      {signInForm.formState.errors.email && (
                        <p role="alert" className="mt-1.5 text-xs text-red-700">
                          {signInForm.formState.errors.email.message}
                        </p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="signin-password"
                          className="block text-sm font-medium text-[#0B2545]"
                        >
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const email = signInForm.getValues("email");
                            if (email) forgotForm.setValue("email", email);
                            setForgotMode(true);
                            setNotice(null);
                          }}
                          className="text-xs font-medium text-[#2E6F9E] hover:underline"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative mt-1.5">
                        <input
                          id="signin-password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          {...signInForm.register("password")}
                          className={`${inputBase} mt-0 pr-10`}
                          placeholder="Enter your password"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute inset-y-0 right-0 flex items-center px-3 text-[#5A6470] hover:text-[#0B2545]"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {signInForm.formState.errors.password && (
                        <p role="alert" className="mt-1.5 text-xs text-red-700">
                          {signInForm.formState.errors.password.message}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0B2545] py-3 text-sm font-semibold text-[#FAF6F0] shadow-xs transition-all hover:-translate-y-0.5 hover:bg-[#2E6F9E] hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:translate-y-0"
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                      <span>{submitting ? "Signing in…" : "Sign In"}</span>
                    </button>
                  </form>
                ) : (
                  <form
                    onSubmit={signUpForm.handleSubmit(handleSignUp)}
                    noValidate
                    className="space-y-4"
                  >
                    <div>
                      <label htmlFor="signup-name" className="block text-sm font-medium text-[#0B2545]">
                        Full name
                      </label>
                      <input
                        id="signup-name"
                        type="text"
                        autoComplete="name"
                        {...signUpForm.register("fullName")}
                        className={inputBase}
                        placeholder="Your full name"
                      />
                      {signUpForm.formState.errors.fullName && (
                        <p role="alert" className="mt-1.5 text-xs text-red-700">
                          {signUpForm.formState.errors.fullName.message}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="signup-email" className="block text-sm font-medium text-[#0B2545]">
                        Email address
                      </label>
                      <input
                        id="signup-email"
                        type="email"
                        autoComplete="email"
                        {...signUpForm.register("email")}
                        className={inputBase}
                        placeholder="you@example.com"
                      />
                      {signUpForm.formState.errors.email && (
                        <p role="alert" className="mt-1.5 text-xs text-red-700">
                          {signUpForm.formState.errors.email.message}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="signup-password"
                        className="block text-sm font-medium text-[#0B2545]"
                      >
                        Password
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="signup-password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="new-password"
                          {...signUpForm.register("password")}
                          className={`${inputBase} mt-0 pr-10`}
                          placeholder="Create a password"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute inset-y-0 right-0 flex items-center px-3 text-[#5A6470] hover:text-[#0B2545]"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>

                      {/* Password strength indicator */}
                      <div className="mt-2">
                        <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                          {[1, 2, 3, 4].map((step) => (
                            <div
                              key={step}
                              className={`h-1 rounded-full transition-colors ${
                                strength.score >= step ? strength.color : "bg-[#0B2545]/10"
                              }`}
                            />
                          ))}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A6470]">
                          <ul className="flex flex-wrap gap-x-3 gap-y-1">
                            {requirements.map((req) => (
                              <li
                                key={req.label}
                                className={`inline-flex items-center gap-1 ${
                                  req.met ? "font-medium text-[#0B2545]" : "text-[#5A6470]"
                                }`}
                              >
                                <Check
                                  className={`h-3 w-3 ${
                                    req.met ? "text-[#2E6F9E]" : "text-[#0B2545]/25"
                                  }`}
                                  aria-hidden="true"
                                />
                                {req.label}
                              </li>
                            ))}
                          </ul>
                          {strength.label && (
                            <span className="font-medium text-[#0B2545]">{strength.label}</span>
                          )}
                        </div>
                      </div>

                      {signUpForm.formState.errors.password && (
                        <p role="alert" className="mt-1.5 text-xs text-red-700">
                          {signUpForm.formState.errors.password.message}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="signup-confirm"
                        className="block text-sm font-medium text-[#0B2545]"
                      >
                        Confirm password
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="signup-confirm"
                          type={showConfirmPassword ? "text" : "password"}
                          autoComplete="new-password"
                          {...signUpForm.register("confirmPassword")}
                          className={`${inputBase} mt-0 pr-10`}
                          placeholder="Re-enter your password"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          aria-label={
                            showConfirmPassword ? "Hide confirm password" : "Show confirm password"
                          }
                          className="absolute inset-y-0 right-0 flex items-center px-3 text-[#5A6470] hover:text-[#0B2545]"
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                      {signUpForm.formState.errors.confirmPassword && (
                        <p role="alert" className="mt-1.5 text-xs text-red-700">
                          {signUpForm.formState.errors.confirmPassword.message}
                        </p>
                      )}
                    </div>

                    <p className="text-[11px] leading-relaxed text-[#5A6470]">
                      By creating an account, you acknowledge the CareerOS Terms and Privacy
                      Notice (published prior to public launch).
                    </p>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0B2545] py-3 text-sm font-semibold text-[#FAF6F0] shadow-xs transition-all hover:-translate-y-0.5 hover:bg-[#2E6F9E] hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:translate-y-0"
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                      <span>{submitting ? "Creating account…" : "Create Account"}</span>
                    </button>
                  </form>
                )}
              </>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setNotice(null);
                  }}
                  className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-[#2E6F9E] hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Sign In
                </button>
                <h2 className="text-2xl font-semibold tracking-tight text-[#0B2545]">
                  Reset your password
                </h2>
                <p className="mt-1.5 text-sm text-[#5A6470]">
                  Enter your email address to request password recovery instructions.
                </p>

                <form
                  onSubmit={forgotForm.handleSubmit(handleForgot)}
                  noValidate
                  className="mt-6 space-y-4"
                >
                  <div>
                    <label htmlFor="forgot-email" className="block text-sm font-medium text-[#0B2545]">
                      Email address
                    </label>
                    <input
                      id="forgot-email"
                      type="email"
                      autoComplete="email"
                      {...forgotForm.register("email")}
                      className={inputBase}
                      placeholder="you@example.com"
                    />
                    {forgotForm.formState.errors.email && (
                      <p role="alert" className="mt-1.5 text-xs text-red-700">
                        {forgotForm.formState.errors.email.message}
                      </p>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-full bg-[#0B2545] py-3 text-sm font-semibold text-[#FAF6F0] transition-all hover:-translate-y-0.5 hover:bg-[#2E6F9E]"
                  >
                    Request Reset Link
                  </button>
                </form>
              </div>
            )}

            {serverError && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 p-3.5 text-xs leading-relaxed text-red-800"
              >
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{serverError}</span>
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#2E6F9E]/20 bg-[#DCEBF5]/45 p-3.5 text-xs leading-relaxed text-[#0B2545]"
              >
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2E6F9E]" />
                <span>{notice}</span>
              </div>
            )}

            <p className="mt-6 text-center text-xs text-[#5A6470]">
              Secured with HTTP-only session cookies.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
