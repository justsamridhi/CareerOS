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

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const authStatus = useCareerStore((s) => s.authStatus);

  if (authStatus === "loading") {
    return <AuthLoadingScreen />;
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

  if (authStatus === "authenticated" && user) {
    return <Navigate to={user.profileCompleted ? "/dashboard" : "/onboarding"} replace />;
  }

  return <>{children}</>;
}

