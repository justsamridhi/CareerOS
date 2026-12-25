import { useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import {
  BriefcaseBusiness,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  TrendingUp,
  X,
} from "lucide-react";
import { authApi } from "../services/authApi";
import { useCareerStore } from "../store/useCareerStore";
import { BrandLogo } from "./BrandLogo";

interface AppShellProps {
  children: ReactNode;
  activeSection?: "dashboard" | "workspace" | "progress" | "applications" | "settings";
}

const NAV_ITEMS = [
  { key: "dashboard", label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
  { key: "workspace", label: "Career Workspace", to: "/workspace", icon: BriefcaseBusiness },
  { key: "progress", label: "My Progress", to: "/dashboard#progress", icon: TrendingUp },
  { key: "applications", label: "Application Tracker", to: "/dashboard#applications", icon: Compass },
  { key: "settings", label: "Profile & Settings", to: "/onboarding", icon: Settings },
] as const;

export function AppShell({ children, activeSection }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const { profile, sessionEmail, resetSession } = useCareerStore();

  const handleSignOut = async () => {
    await authApi.logout();
    resetSession();
    navigate("/");
  };

  const displayName = profile.fullName || sessionEmail || "CareerOS Member";

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#F7F2E9]/95 px-4 py-6 border-r border-[#0B2545]/10">
      <div>
        <div className="flex items-center justify-between px-2 pb-8">
          <Link to="/" onClick={() => setMobileOpen(false)}>
            <BrandLogo size="sm" />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-[#5A6470] hover:bg-[#0B2545]/5 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isHash = item.to.includes("#");
            const isActive = activeSection === item.key;

            if (isHash) {
              return (
                <a
                  key={item.key}
                  href={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                    isActive
                      ? "bg-[#0B2545] text-[#FAF6F0]"
                      : "text-[#1E242B]/80 hover:bg-[#DCEBF5]/60 hover:text-[#0B2545]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </a>
              );
            }

            return (
              <NavLink
                key={item.key}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive: routeActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                    isActive || routeActive
                      ? "bg-[#0B2545] text-[#FAF6F0] shadow-sm"
                      : "text-[#1E242B]/80 hover:bg-[#DCEBF5]/60 hover:text-[#0B2545]"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#0B2545]/10 pt-4">
        <div className="px-2 pb-3">
          <p className="truncate text-sm font-medium text-[#0B2545]">{displayName}</p>
          <p className="truncate text-xs text-[#5A6470]">
            {sessionEmail ? sessionEmail : "Local preview session"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-[#5A6470] hover:bg-[#0B2545]/6 hover:text-[#0B2545]"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#1E242B]">
      {/* Desktop persistent sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-[#0B2545]/30 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#0B2545]/10 bg-[#FAF6F0]/90 px-4 py-3 backdrop-blur-md lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="rounded-lg p-1.5 text-[#0B2545] hover:bg-[#0B2545]/5"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <Link to="/">
          <BrandLogo size="sm" />
        </Link>
        <Link
          to="/workspace"
          className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#2E6F9E] hover:bg-[#DCEBF5]/60"
        >
          Workspace
        </Link>
      </header>

      <main className="min-h-screen bg-[#FAF6F0] lg:pl-64">
        <div
          className="min-h-screen"
          style={{
            background:
              "radial-gradient(ellipse 70% 38% at 85% 0%, rgba(139,186,217,0.16), transparent 65%), radial-gradient(ellipse 55% 32% at 10% 100%, rgba(220,235,245,0.28), transparent 70%)",
          }}
        >
          <div className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

