import {
  Briefcase,
  Film,
  HeartHandshake,
  History,
  MessageSquareText,
  Mic,
  Sparkles,
} from "lucide-react";

export type CompanionTab =
  | "voice"
  | "brand"
  | "communication"
  | "eq"
  | "practice"
  | "studio"
  | "history";

export type PrimarySection = "voice" | "brand" | "studio" | "history";

interface PrimaryItem {
  id: PrimarySection;
  label: string;
  description: string;
  icon: typeof Mic;
  /** Angle in degrees around the right-facing semi-circular clock dial (-66° to +66°). */
  angleDeg: number;
}

const DIAL_CX = 20;
const DIAL_CY = 148;
const DIAL_RADIUS = 96;
const DIAL_W = 148;
const DIAL_H = 296;

const PRIMARY_ITEMS: ReadonlyArray<PrimaryItem> = [
  {
    id: "voice",
    label: "Voice",
    description: "Talk with your AI Companion",
    icon: Mic,
    angleDeg: -66,
  },
  {
    id: "brand",
    label: "Personal Brand",
    description: "Identity, EQ & frameworks",
    icon: Sparkles,
    angleDeg: -22,
  },
  {
    id: "studio",
    label: "Content Studio",
    description: "Multilingual localization",
    icon: Film,
    angleDeg: 22,
  },
  {
    id: "history",
    label: "History",
    description: "Saved work & privacy",
    icon: History,
    angleDeg: 66,
  },
];

// 13 precision radial tick marks every 11° across the semi-circular arc (-66° to +66°)
const TICK_ANGLES = Array.from({ length: 13 }, (_, i) => -66 + i * 11);

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

export const PERSONAL_BRAND_SUBTABS: ReadonlyArray<{
  id: Extract<CompanionTab, "brand" | "communication" | "eq" | "practice">;
  label: string;
  icon: typeof Sparkles;
}> = [
  { id: "brand", label: "Brand Journey", icon: Sparkles },
  { id: "communication", label: "Communication Lab", icon: MessageSquareText },
  { id: "eq", label: "Emotional Intelligence", icon: HeartHandshake },
  { id: "practice", label: "Real-World Practice", icon: Briefcase },
];

export function primarySectionForTab(tab: CompanionTab): PrimarySection {
  if (tab === "brand" || tab === "communication" || tab === "eq" || tab === "practice") {
    return "brand";
  }
  return tab;
}

interface CompanionFloatingDockProps {
  activeTab: CompanionTab;
  onSelectTab: (tab: CompanionTab) => void;
}

/**
 * Clock-inspired semi-circular floating navigation instrument.
 * - Desktop (`lg+`): layered glass dial with concentric rings, radial tick marks,
 *   a smoothly rotating clock hand pointing to the active section, and a gentle slow sweep.
 * - Mobile / Tablet (`< lg`): compact floating bottom glass pill dock.
 */
export function CompanionFloatingDock({
  activeTab,
  onSelectTab,
}: CompanionFloatingDockProps) {
  const activePrimary = primarySectionForTab(activeTab);
  const activeIdx = Math.max(
    0,
    PRIMARY_ITEMS.findIndex((i) => i.id === activePrimary),
  );
  const activeAngle = PRIMARY_ITEMS[activeIdx]!.angleDeg;

  return (
    <>
      {/* Desktop semi-circular clock dial */}
      <nav
        aria-label="Companion sections"
        className="fixed top-1/2 left-0 z-30 hidden -translate-y-1/2 lg:flex"
      >
        <div
          className="relative"
          style={{ width: `${DIAL_W}px`, height: `${DIAL_H}px` }}
        >
          {/* Frosted glass semi-circular dial plate */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-0 -translate-y-1/2 rounded-r-full border border-l-0 border-[#0B2545]/12 bg-gradient-to-r from-[#FAF6F0]/88 via-white/75 to-[#DCEBF5]/45 shadow-[0_14px_40px_rgba(11,37,69,0.10)] backdrop-blur-md"
            style={{ width: `${DIAL_W - 6}px`, height: `${DIAL_H - 16}px` }}
          />

          {/* SVG concentric rings, ticks, slow orbital sweep & rotating hand */}
          <svg
            aria-hidden="true"
            viewBox={`0 0 ${DIAL_W} ${DIAL_H}`}
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            fill="none"
          >
            {/* Outer subtle bezel ring */}
            <circle
              cx={DIAL_CX}
              cy={DIAL_CY}
              r={DIAL_RADIUS + 20}
              stroke="#0B2545"
              strokeOpacity="0.09"
              strokeWidth="1"
            />
            {/* Main orbit track */}
            <circle
              cx={DIAL_CX}
              cy={DIAL_CY}
              r={DIAL_RADIUS}
              stroke="#2E6F9E"
              strokeOpacity="0.22"
              strokeWidth="1.25"
              strokeDasharray="2 4"
            />
            {/* Inner glass ring */}
            <circle
              cx={DIAL_CX}
              cy={DIAL_CY}
              r={68}
              stroke="#0B2545"
              strokeOpacity="0.1"
              strokeWidth="1"
            />
            {/* Slow continuous clock-like orbital ring */}
            <g
              className="motion-safe:animate-[spin_36s_linear_infinite]"
              style={{ transformOrigin: `${DIAL_CX}px ${DIAL_CY}px` }}
            >
              <circle
                cx={DIAL_CX}
                cy={DIAL_CY}
                r={48}
                stroke="#2E6F9E"
                strokeOpacity="0.24"
                strokeWidth="1"
                strokeDasharray="4 10"
              />
            </g>

            {/* Radial clock tick marks */}
            {TICK_ANGLES.map((deg) => {
              const isMajor = PRIMARY_ITEMS.some((item) => item.angleDeg === deg);
              const isSelected = deg === activeAngle;
              const inner = polar(DIAL_CX, DIAL_CY, isMajor ? 72 : 76, deg);
              const outer = polar(DIAL_CX, DIAL_CY, isMajor ? 83 : 80, deg);
              return (
                <line
                  key={deg}
                  x1={inner.x}
                  y1={inner.y}
                  x2={outer.x}
                  y2={outer.y}
                  stroke={isSelected ? "#2E6F9E" : "#0B2545"}
                  strokeOpacity={isSelected ? 0.9 : isMajor ? 0.35 : 0.16}
                  strokeWidth={isSelected ? 2.2 : isMajor ? 1.5 : 1}
                  strokeLinecap="round"
                  className="transition-all duration-300"
                />
              );
            })}

            {/* Rotating clock hand pointing smoothly to the active destination */}
            <g
              style={{
                transform: `rotate(${activeAngle}deg)`,
                transformOrigin: `${DIAL_CX}px ${DIAL_CY}px`,
                transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              <line
                x1={DIAL_CX}
                y1={DIAL_CY}
                x2={DIAL_CX + DIAL_RADIUS - 26}
                y2={DIAL_CY}
                stroke="#2E6F9E"
                strokeOpacity="0.65"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle
                cx={DIAL_CX + DIAL_RADIUS - 26}
                cy={DIAL_CY}
                r="2.8"
                fill="#0B2545"
              />
            </g>

            {/* Center pivot jewel */}
            <circle
              cx={DIAL_CX}
              cy={DIAL_CY}
              r="11"
              fill="#FAF6F0"
              stroke="#0B2545"
              strokeOpacity="0.18"
              strokeWidth="1.25"
            />
            <circle cx={DIAL_CX} cy={DIAL_CY} r="4" fill="#2E6F9E" />
          </svg>

          {/* Subtle numeric dial readout beside pivot */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute text-[9px] font-bold tracking-[0.14em] text-[#0B2545]/55"
            style={{ left: `${DIAL_CX - 6}px`, top: `${DIAL_CY + 17}px` }}
          >
            {String(activeIdx + 1).padStart(2, "0")}/{PRIMARY_ITEMS.length}
          </span>

          {/* Circular navigation buttons placed along the true arc */}
          {PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePrimary === item.id;
            const pos = polar(DIAL_CX, DIAL_CY, DIAL_RADIUS, item.angleDeg);
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
                onClick={() => onSelectTab(item.id)}
                style={{
                  left: `${pos.x}px`,
                  top: `${pos.y}px`,
                }}
                className="group absolute -translate-x-1/2 -translate-y-1/2 focus:outline-none"
              >
                {/* Gentle breathing halo on active destination */}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full bg-[#2E6F9E]/20 motion-safe:animate-pulse"
                    style={{ transform: "scale(1.3)" }}
                  />
                )}

                <span
                  className={`relative flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-all duration-300 ease-out ${
                    isActive
                      ? "scale-110 border-[#0B2545] bg-[#0B2545] text-[#FAF6F0] shadow-[0_10px_24px_rgba(11,37,69,0.28)] ring-2 ring-[#2E6F9E]/30"
                      : "border-[#0B2545]/14 bg-white/92 text-[#45515E] shadow-[0_4px_14px_rgba(11,37,69,0.08)] hover:scale-110 hover:border-[#2E6F9E]/55 hover:bg-white hover:text-[#0B2545]"
                  } group-focus-visible:ring-4 group-focus-visible:ring-[#2E6F9E]/35`}
                >
                  <Icon
                    className={`h-[18px] w-[18px] transition-transform duration-200 ${
                      isActive ? "scale-105" : "group-hover:scale-105"
                    }`}
                    aria-hidden="true"
                  />
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#FAF6F0] bg-[#2E6F9E]"
                    />
                  )}
                </span>

                {/* Polished hover/focus tooltip */}
                <span className="pointer-events-none absolute top-1/2 left-[calc(100%+12px)] -translate-y-1/2 -translate-x-1 whitespace-nowrap rounded-xl border border-[#0B2545]/12 bg-white/96 px-3 py-1.5 text-left opacity-0 shadow-[0_8px_22px_rgba(11,37,69,0.12)] backdrop-blur-md transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100">
                  <span className="block text-xs font-semibold leading-none text-[#0B2545]">
                    {item.label}
                  </span>
                  <span className="mt-1 block text-[10px] leading-none text-[#5A6470]">
                    {item.description}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile & Tablet compact floating bottom pill dock */}
      <nav
        aria-label="Companion mobile navigation"
        className="fixed right-3 bottom-3 left-3 z-30 mx-auto flex max-w-md items-center justify-around rounded-full border border-[#0B2545]/12 bg-[#FAF6F0]/92 px-2 py-1.5 shadow-[0_8px_28px_rgba(11,37,69,0.14)] backdrop-blur-md lg:hidden"
      >
        {PRIMARY_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePrimary === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded-full px-3 py-1.5 text-[10px] font-semibold transition-all duration-200 ${
                isActive
                  ? "bg-[#0B2545] text-[#FAF6F0] shadow-xs"
                  : "text-[#45515E] hover:text-[#0B2545]"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="truncate">
                {item.id === "studio" ? "Studio" : item.id === "brand" ? "Brand" : item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}

interface PersonalBrandSubNavProps {
  activeTab: CompanionTab;
  onSelectTab: (tab: CompanionTab) => void;
}

/**
 * Contextual secondary navigation shown ONLY when Personal Brand is active.
 * Never acts as a permanent global header.
 */
export function PersonalBrandSubNav({
  activeTab,
  onSelectTab,
}: PersonalBrandSubNavProps) {
  return (
    <div
      role="tablist"
      aria-label="Personal Brand sections"
      className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-1.5 px-4 pt-5 transition-opacity duration-200 sm:px-6 lg:pr-8 lg:pl-28"
    >
      {PERSONAL_BRAND_SUBTABS.map((sub) => {
        const Icon = sub.icon;
        const isActive = activeTab === sub.id;
        return (
          <button
            key={sub.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onSelectTab(sub.id)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ${
              isActive
                ? "border-[#0B2545] bg-[#0B2545] text-[#FAF6F0] shadow-xs"
                : "border-[#0B2545]/12 bg-white/85 text-[#45515E] backdrop-blur-xs hover:border-[#2E6F9E]/45 hover:bg-white hover:text-[#0B2545]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{sub.label}</span>
          </button>
        );
      })}
    </div>
  );
}
