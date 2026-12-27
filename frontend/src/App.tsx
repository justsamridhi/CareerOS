import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { GuestOnlyRoute, ProtectedRoute } from "./components/ProtectedRoute";
import { useCareerStore } from "./store/useCareerStore";

const LandingPage = lazy(() =>
  import("./pages/LandingPage").then((m) => ({ default: m.LandingPage })),
);
const AuthPage = lazy(() =>
  import("./pages/AuthPage").then((m) => ({ default: m.AuthPage })),
);
const OnboardingPage = lazy(() =>
  import("./pages/OnboardingPage").then((m) => ({ default: m.OnboardingPage })),
);
const DashboardPage = lazy(() =>
  import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })),
);
const WorkspacePage = lazy(() =>
  import("./pages/WorkspacePage").then((m) => ({ default: m.WorkspacePage })),
);
const CompanionPage = lazy(() =>
  import("./pages/CompanionPage").then((m) => ({ default: m.CompanionPage })),
);
const BrandBuilderPage = lazy(() =>
  import("./pages/BrandBuilderPage").then((m) => ({ default: m.BrandBuilderPage })),
);

function PageFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen items-center justify-center bg-[#FAF6F0] px-6 text-center"
    >
      <div
        aria-hidden="true"
        className="h-8 w-8 animate-spin rounded-full border-2 border-[#0B2545]/15 border-t-[#2E6F9E]"
      />
    </div>
  );
}

export function App() {
  const checkSession = useCareerStore((s) => s.checkSession);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  return (
    <BrowserRouter>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route
            path="/auth"
            element={
              <GuestOnlyRoute>
                <AuthPage />
              </GuestOnlyRoute>
            }
          />
          <Route
            path="/onboarding"
            element={
              <ProtectedRoute>
                <OnboardingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route path="/workspace" element={<WorkspacePage />} />
          <Route
            path="/companion"
            element={
              <ProtectedRoute>
                <CompanionPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/brand-builder"
            element={
              <ProtectedRoute>
                <BrandBuilderPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
