import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { ChevronDown, LogOut, Menu, User, X } from "lucide-react";
import { authApi } from "../services/authApi";
import { useCareerStore } from "../store/useCareerStore";
import { BrandLogo } from "./BrandLogo";

interface DashboardShellProps {
  children: ReactNode;
}

const NAV_LINKS = [
  { label: "Dashboard", to: "/dashboard", isHash: false },
  { label: "Career Workspace", to: "/workspace", isHash: false },
  { label: "My Progress", to: "#progress", isHash: true },
  { label: "Career Vault", to: "#vault", isHash: true },
  { label: "Profile", to: "/onboarding", isHash: false },
] as const;

export function DashboardShell({ children }: DashboardShellProps) {
  const navigate = useNavigate();
  const { user, profile, sessionEmail, resetSession } = useCareerStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const displayName = user?.fullName || profile.fullName || sessionEmail || "Account";

  const handleSignOut = async () => {
    setMenuOpen(false);
    setMobileOpen(false);
    await authApi.logout();
    resetSession();
    navigate("/");
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F7F3EC] text-[#1E242B]">
      {/* Visible soft navy-to-ocean-blue ambient gradient canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        style={{
          background:
            "linear-gradient(155deg, rgba(220,235,245,0.68) 0%, rgba(247,243,236,0.92) 42%, rgba(212,230,242,0.72) 100%)",
        }}
      >
        <div
          className="dashboard-ambient-glow absolute -top-40 -right-28 h-[620px] w-[620px] rounded-full blur-3xl"
          style={{
            background:
              "radial-gradient(circle at 40% 40%, rgba(46,111,158,0.28), rgba(11,37,69,0.16) 52%, transparent 74%)",
          }}
        />
        <div
          className="dashboard-ambient-glow absolute top-[18%] -left-36 h-[560px] w-[560px] rounded-full blur-3xl"
          style={{
            animationDelay: "-9s",
            background:
              "radial-gradient(circle at 50% 50%, rgba(139,186,217,0.46), rgba(46,111,158,0.16) 55%, transparent 76%)",
          }}
        />
        <div
          className="absolute -bottom-36 left-[28%] h-[480px] w-[720px] rounded-full blur-3xl"
          style={{
            background:
              "radial-gradient(ellipse at 50% 50%, rgba(139,186,217,0.34), rgba(220,235,245,0.2) 55%, transparent 78%)",
          }}
        />
      </div>

      {/* Clean horizontal top navigation — no sidebar */}
      <header className="sticky top-0 z-30 border-b border-[#0B2545]/10 bg-[#F7F3EC]/72 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <Link to="/" aria-label="CareerOS home" className="shrink-0">
            <BrandLogo size="sm" />
          </Link>

          <nav aria-label="Dashboard navigation" className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((item) =>
              item.isHash ? (
                <a
                  key={item.label}
                  href={item.to}
                  className="rounded-full px-3.5 py-2 text-sm font-medium text-[#5A6470] transition-colors hover:bg-[#0B2545]/5 hover:text-[#0B2545]"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  to={item.to}
                  className={`rounded-full px-4 py-2 text-sm font-medium transition-all duration-200 ${
                    item.to === "/dashboard"
                      ? "bg-[#0B2545]/9 text-[#0B2545] shadow-2xs"
                      : "text-[#5A6470] hover:bg-[#0B2545]/5 hover:text-[#0B2545]"
                  }`}
                >
                  {item.label}
                </Link>
              ),
            )}
          </nav>

          {/* Desktop user menu */}
          <div className="relative hidden md:block">
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-full border border-[#0B2545]/12 bg-white/80 px-3.5 py-1.5 text-sm font-medium text-[#0B2545] transition-colors hover:border-[#2E6F9E]/40 hover:bg-white"
            >
              <User className="h-3.5 w-3.5 text-[#2E6F9E]" aria-hidden="true" />
              <span className="max-w-[140px] truncate">{displayName}</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#5A6470]" aria-hidden="true" />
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

        {/* Mobile compact nav */}
        {mobileOpen && (
          <nav
            aria-label="Mobile dashboard navigation"
            className="border-t border-[#0B2545]/8 bg-[#FAF6F0] px-5 py-4 md:hidden"
          >
            <div className="space-y-1">
              {NAV_LINKS.map((item) =>
                item.isHash ? (
                  <a
                    key={item.label}
                    href={item.to}
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-xl px-3 py-2 text-sm font-medium text-[#1E242B] hover:bg-[#DCEBF5]/45"
                  >
                    {item.label}
                  </a>
                ) : (
                  <Link
                    key={item.label}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-xl px-3 py-2 text-sm font-medium text-[#1E242B] hover:bg-[#DCEBF5]/45"
                  >
                    {item.label}
                  </Link>
                ),
              )}
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-[#5A6470] hover:bg-[#0B2545]/5 hover:text-[#0B2545]"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign out</span>
              </button>
            </div>
          </nav>
        )}
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-12">{children}</main>

      <footer className="relative z-10 border-t border-[#0B2545]/10 bg-[#F7F3EC]/55 py-6 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 text-xs text-[#5A6470] sm:px-8">
          <span>CareerOS</span>
          <span>Try the real job before you commit to the career.</span>
        </div>
      </footer>
    </div>
  );
}

