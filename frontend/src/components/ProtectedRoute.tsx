import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { useCareerStore } from "../store/useCareerStore";

function AuthLoadingScreen() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen items-center justify-center bg-[#FAF6F0] px-6 text-center"
    >
      <div>
        <div
          aria-hidden="true"
          className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#0B2545]/15 border-t-[#2E6F9E]"
        />
        <p className="mt-4 text-sm font-medium text-[#5A6470]">Checking your session…</p>
      </div>
    </div>
  );
}

function AuthErrorScreen() {
  const authError = useCareerStore((s) => s.authError);
  const checkSession = useCareerStore((s) => s.checkSession);

  return (
    <div
      role="alert"
      className="flex min-h-screen items-center justify-center bg-[#FAF6F0] px-6 text-center"
    >
      <div className="max-w-sm rounded-3xl border border-[#0B2545]/12 bg-white/85 p-7 shadow-sm">
        <h1 className="text-lg font-semibold text-[#0B2545]">Unable to verify session</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#5A6470]">
          {authError || "The server could not be reached. Please try again."}
        </p>
        <button
          type="button"
          onClick={() => void checkSession()}
          className="mt-5 rounded-full bg-[#0B2545] px-6 py-2.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
        >
          Retry
        </button>
      </div>
    </div>
  );
}

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const authStatus = useCareerStore((s) => s.authStatus);

  if (authStatus === "loading") {
    return <AuthLoadingScreen />;
  }

  if (authStatus === "error") {
    return <AuthErrorScreen />;
  }

  if (authStatus !== "authenticated") {
    return <Navigate to="/auth?mode=signin" replace />;
  }

  return <>{children}</>;
}

export function GuestOnlyRoute({ children }: { children: ReactNode }) {
  const authStatus = useCareerStore((s) => s.authStatus);
  const user = useCareerStore((s) => s.user);

  if (authStatus === "loading") {
    return <AuthLoadingScreen />;
  }

  if (authStatus === "error") {
    return <AuthErrorScreen />;
  }

  if (authStatus === "authenticated" && user) {
    return <Navigate to={user.profileCompleted ? "/dashboard" : "/onboarding"} replace />;
  }

  return <>{children}</>;
}
