import { useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ChevronDown, LogOut, Menu, User, X } from "lucide-react";
import { authApi } from "../services/authApi";
import { useCareerStore } from "../store/useCareerStore";
import { BrandLogo } from "./BrandLogo";
import { LiquidGlassBackground } from "./LiquidGlassBackground";
import {
  bugReportMailto,
  buildMailtoUrl,
  helpRequestMailto,
} from "../utils/contactEmail";

interface DashboardShellProps {
  children: ReactNode;
}

const NAV_LINKS = [
  { label: "Dashboard", to: "/dashboard" },
  { label: "Career Workspace", to: "/workspace" },
  { label: "My Progress", to: "/dashboard#progress" },
  { label: "Career Vault", to: "/dashboard#vault" },
  { label: "Profile", to: "/onboarding" },
] as const;

function getFooterLinks(currentPath: string) {
  return [
    { label: "Connect with Us", to: "/#contact" },
    { label: "About Us", to: "/dashboard" },
    { label: "Career Explorer", to: "/workspace?tab=explorer" },
    { label: "Home", to: "/" },
    { label: "Credits", to: buildMailtoUrl("CareerOS - Credits & Attribution Enquiry") },
    { label: "Help Center", to: helpRequestMailto() },
    { label: "Summons Notices", to: buildMailtoUrl("CareerOS - Summons / Legal Notice Enquiry") },
    { label: "Report Issues", to: bugReportMailto(currentPath) },
    { label: "Privacy Policy", to: buildMailtoUrl("CareerOS - Privacy Policy Request") },
    { label: "Terms and Conditions", to: buildMailtoUrl("CareerOS - Terms and Conditions Request") },
    { label: "Trust & Safety", to: buildMailtoUrl("CareerOS - Trust & Safety Enquiry") },
  ] as const;
}

export function DashboardShell({ children }: DashboardShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, authStatus, profile, sessionEmail, resetSession } = useCareerStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isAuthenticated = authStatus === "authenticated" && Boolean(user);
  const displayName = user?.fullName || profile.fullName || sessionEmail || "Account";

  const isActiveLink = (to: string): boolean => {
    if (to === "/dashboard")
      return location.pathname === "/dashboard" && location.hash !== "#progress" && location.hash !== "#vault";
    if (to === "/dashboard#progress")
      return location.pathname === "/dashboard" && location.hash === "#progress";
    if (to === "/dashboard#vault")
      return location.pathname === "/dashboard" && location.hash === "#vault";
    return location.pathname === to;
  };

  const handleSignOut = async () => {
    setMenuOpen(false);
    setMobileOpen(false);
    await authApi.logout();
    resetSession();
    navigate("/");
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#FAF6F0] text-[#1E242B]">
      <LiquidGlassBackground />

      {/* Unified horizontal top navigation — no sidebar */}
      <header className="sticky top-0 z-30 border-b border-[#0B2545]/10 bg-[#FAF6F0]/78 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
          <Link to="/" aria-label="CareerOS home" className="shrink-0">
            <BrandLogo size="sm" />
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.label}
                to={item.to}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-all duration-200 ${
                  isActiveLink(item.to)
                    ? "bg-[#0B2545]/10 text-[#0B2545] shadow-2xs"
                    : "text-[#45515E] hover:bg-[#0B2545]/5 hover:text-[#0B2545]"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Desktop user menu or guest auth links */}
          <div className="relative hidden md:block">
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-2 rounded-full border border-[#0B2545]/12 bg-white/80 px-3.5 py-1.5 text-sm font-medium text-[#0B2545] transition-colors hover:border-[#2E6F9E]/40 hover:bg-white"
                >
                  <User className="h-3.5 w-3.5 shrink-0 text-[#2E6F9E]" aria-hidden="true" />
                  <span className="max-w-[140px] truncate">{displayName}</span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#5A6470]" aria-hidden="true" />
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-48 rounded-2xl border border-[#0B2545]/10 bg-white p-1.5 shadow-lg"
                  >
                    <Link
                      role="menuitem"
                      to="/onboarding"
                      onClick={() => setMenuOpen(false)}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-[#1E242B] hover:bg-[#FAF6F0]"
                    >
                      <User className="h-4 w-4 text-[#2E6F9E]" />
                      <span>Profile</span>
                    </Link>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-[#5A6470] hover:bg-[#FAF6F0] hover:text-[#0B2545]"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Sign out</span>
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/auth?mode=signin"
                  className="rounded-full px-3.5 py-1.5 text-sm font-medium text-[#0B2545] hover:bg-[#0B2545]/5"
                >
                  Sign In
                </Link>
                <Link
                  to="/auth?mode=signup"
                  className="rounded-full bg-[#0B2545] px-4 py-1.5 text-sm font-semibold text-[#FAF6F0] hover:bg-[#2E6F9E]"
                >
                  Sign Up
                </Link>
              </div>
            )}
          </div>

          {/* Mobile menu button */}
          <button
            type="button"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="rounded-lg p-2 text-[#0B2545] hover:bg-[#0B2545]/5 md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile navigation */}
        {mobileOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-[#0B2545]/8 bg-[#FAF6F0]/95 px-4 py-4 md:hidden"
          >
            <div className="space-y-1">
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`block rounded-xl px-3 py-2.5 text-sm font-medium ${
                    isActiveLink(item.to)
                      ? "bg-[#0B2545]/10 text-[#0B2545]"
                      : "text-[#1E242B] hover:bg-[#DCEBF5]/45"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-[#5A6470] hover:bg-[#0B2545]/5 hover:text-[#0B2545]"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign out</span>
              </button>
            </div>
          </nav>
        )}
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8 sm:py-12">
        {children}
      </main>

      <footer className="relative z-10 border-t border-[#0B2545]/10 bg-[#FAF6F0]/75 py-8 backdrop-blur-xs">
        <div className="mx-auto max-w-6xl space-y-5 px-4 text-xs text-[#45515E] sm:px-8">
          <nav aria-label="Footer links" className="flex flex-wrap gap-x-5 gap-y-2.5">
            {getFooterLinks(location.pathname).map((item) =>
              item.to.startsWith("mailto:") ? (
                <a
                  key={item.label}
                  href={item.to}
                  className="transition-colors hover:text-[#0B2545] hover:underline focus-visible:rounded focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  to={item.to}
                  className="transition-colors hover:text-[#0B2545] hover:underline focus-visible:rounded focus-visible:ring-2 focus-visible:ring-[#2E6F9E]/50 focus-visible:outline-none"
                >
                  {item.label}
                </Link>
              ),
            )}
          </nav>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#0B2545]/8 pt-4">
            <span className="font-medium text-[#0B2545]">CareerOS</span>
            <span>Try the real job before you commit to the career.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
