import { useId } from "react";

export type DebateCatSide = "for" | "against" | "neutral";
export type DebateCatState = "idle" | "speaking" | "listening" | "thinking";

interface DebateCatAvatarProps {
  side: DebateCatSide;
  name: string;
  state?: DebateCatState;
  isSpeaking?: boolean;
  isYou?: boolean;
  size?: number;
}

/**
 * Original CareerOS seated debate cat artwork — directly matching the AI Companion cat mascot.
 * - Blue ("FOR"), Red ("AGAINST"), and warm Slate-Ivory ("MODERATOR").
 * - Uses unique SVG gradient IDs per instance so multiple cats never collide.
 * - Respects prefers-reduced-motion via Tailwind `motion-safe:` + reduced SMIL animation.
 */
export function DebateCatAvatar({
  side,
  name,
  state,
  isSpeaking = false,
  isYou = false,
  size = 78,
}: DebateCatAvatarProps) {
  const uid = useId().replace(/:/g, "");
  const effectiveState: DebateCatState = state ?? (isSpeaking ? "speaking" : "idle");

  const palette =
    side === "for"
      ? {
          headTop: "#1B4472",
          headBottom: "#0B2545",
          bodyTop: "#163B66",
          bodyBottom: "#0B2545",
          paw: "#163B66",
          ear: "#0B2545",
          earInner: "#EFE6D8",
          accent: "#2E6F9E",
          accentLight: "#3B82B5",
          accentDark: "#245A82",
          soft: "#DCEBF5",
          iris: "#1D4E78",
          badge: "bg-[#DCEBF5] text-[#0B2545] border-[#2E6F9E]/35",
          ring: "ring-[#2E6F9E]/45",
          label: "FOR",
        }
      : side === "against"
        ? {
            headTop: "#8B261D",
            headBottom: "#4A120E",
            bodyTop: "#7A2018",
            bodyBottom: "#4A120E",
            paw: "#6A1B14",
            ear: "#4A120E",
            earInner: "#F5E2DF",
            accent: "#B42318",
            accentLight: "#D14034",
            accentDark: "#8F1C13",
            soft: "#FDECEC",
            iris: "#8F1C13",
            badge: "bg-[#FDECEC] text-[#7A271A] border-[#B42318]/35",
            ring: "ring-[#B42318]/40",
            label: "AGAINST",
          }
        : {
            headTop: "#4A5868",
            headBottom: "#28323E",
            bodyTop: "#3F4C5A",
            bodyBottom: "#28323E",
            paw: "#36424F",
            ear: "#28323E",
            earInner: "#EFE6D8",
            accent: "#64748B",
            accentLight: "#7B8A9C",
            accentDark: "#475569",
            soft: "#F2EDE4",
            iris: "#334155",
            badge: "bg-[#FAF6F0] text-[#45515E] border-[#0B2545]/20",
            ring: "ring-[#0B2545]/25",
            label: "MODERATOR",
          };

  const haloId = `dcat-halo-${uid}`;
  const headId = `dcat-head-${uid}`;
  const bodyId = `dcat-body-${uid}`;
  const phoneId = `dcat-phone-${uid}`;

  const activeRing =
    effectiveState === "speaking"
      ? `ring-2 ${palette.ring}`
      : effectiveState === "listening"
        ? "ring-2 ring-emerald-500/45"
        : effectiveState === "thinking"
          ? "ring-2 ring-amber-400/55"
          : "";

  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <div
        className={`relative rounded-2xl p-0.5 transition-all duration-200 ${activeRing} ${
          effectiveState === "speaking" ? "motion-safe:-translate-y-0.5" : ""
        }`}
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 220 205"
          fill="none"
          role="img"
          aria-label={`${name} (${palette.label}) is ${effectiveState}`}
          className="block select-none"
        >
          <defs>
            <radialGradient id={haloId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={palette.soft} stopOpacity="0.95" />
              <stop offset="68%" stopColor={palette.soft} stopOpacity="0.35" />
              <stop offset="100%" stopColor="#FAF6F0" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={headId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.headTop} />
              <stop offset="100%" stopColor={palette.headBottom} />
            </linearGradient>
            <linearGradient id={bodyId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.bodyTop} />
              <stop offset="100%" stopColor={palette.bodyBottom} />
            </linearGradient>
            <linearGradient id={phoneId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.accentLight} />
              <stop offset="100%" stopColor={palette.accentDark} />
            </linearGradient>
          </defs>

          {/* Soft ambient halo */}
          <circle cx="110" cy="112" r="94" fill={`url(#${haloId})`} />

          {/* Ground shadow */}
          <ellipse cx="110" cy="189" rx="52" ry="8.5" fill={palette.headBottom} opacity="0.14" />

          {/* Speaking waves */}
          {effectiveState === "speaking" && (
            <g
              stroke={palette.accent}
              strokeWidth="3.2"
              strokeLinecap="round"
              opacity="0.78"
              className="motion-safe:animate-pulse"
            >
              <path d="M36 80 Q24 96 36 112" />
              <path d="M184 80 Q196 96 184 112" />
            </g>
          )}

          {/* Listening ring */}
          {effectiveState === "listening" && (
            <circle
              cx="110"
              cy="104"
              r="78"
              stroke={palette.accent}
              strokeWidth="2"
              strokeDasharray="8 6"
              opacity="0.45"
              className="motion-safe:animate-pulse"
            />
          )}

          {/* Gentle tail */}
          <path
            d="M142 178 C176 178 184 148 164 137 C157 133 153 139 156 144"
            stroke={palette.ear}
            strokeWidth="12"
            strokeLinecap="round"
          />

          {/* Seated body */}
          <path
            d="M72 184 C72 140 82 120 110 120 C138 120 148 140 148 184 C148 188 144 190 140 190 L80 190 C76 190 72 188 72 184 Z"
            fill={`url(#${bodyId})`}
          />
          {/* Warm cream chest patch */}
          <path
            d="M93 188 C93 156 99 138 110 138 C121 138 127 156 127 188 Z"
            fill="#FAF6F0"
          />
          {/* Collar band + charm */}
          <path
            d="M84 127 Q110 138 136 127"
            stroke={palette.accent}
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <circle
            cx="110"
            cy="136"
            r="4.5"
            fill={palette.soft}
            stroke={palette.accent}
            strokeWidth="1.8"
          />
          {/* Front paws */}
          <ellipse cx="95" cy="187" rx="11" ry="6.5" fill={palette.paw} />
          <ellipse cx="125" cy="187" rx="11" ry="6.5" fill={palette.paw} />
          <ellipse cx="95" cy="186" rx="6" ry="3.2" fill={palette.soft} opacity="0.28" />
          <ellipse cx="125" cy="186" rx="6" ry="3.2" fill={palette.soft} opacity="0.28" />

          {/* Ears */}
          <path
            d="M72 78 L66 36 L98 62 Z"
            fill={palette.ear}
            stroke={palette.ear}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path d="M76 72 L72 47 L93 64 Z" fill={palette.earInner} />
          <path
            d="M148 78 L154 36 L122 62 Z"
            fill={palette.ear}
            stroke={palette.ear}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path d="M144 72 L148 47 L127 64 Z" fill={palette.earInner} />

          {/* Headphone arch */}
          <path
            d="M58 92 C58 46 162 46 162 92"
            stroke={`url(#${phoneId})`}
            strokeWidth="8.5"
            strokeLinecap="round"
          />

          {/* Head */}
          <ellipse cx="110" cy="92" rx="46" ry="39" fill={`url(#${headId})`} />
          {/* Cream muzzle & blush */}
          <ellipse cx="110" cy="109" rx="22" ry="14" fill="#FAF6F0" opacity="0.96" />
          <ellipse cx="81" cy="104" rx="6.5" ry="3.8" fill={palette.soft} opacity="0.52" />
          <ellipse cx="139" cy="104" rx="6.5" ry="3.8" fill={palette.soft} opacity="0.52" />

          {/* Whiskers */}
          <g stroke={palette.soft} strokeWidth="1.6" strokeLinecap="round" opacity="0.6">
            <line x1="76" y1="102" x2="58" y2="99" />
            <line x1="76" y1="109" x2="57" y2="112" />
            <line x1="144" y1="102" x2="162" y2="99" />
            <line x1="144" y1="109" x2="163" y2="112" />
          </g>

          {/* Headphone ear cups */}
          <rect x="48" y="75" width="19" height="35" rx="9" fill={`url(#${phoneId})`} />
          <rect x="153" y="75" width="19" height="35" rx="9" fill={`url(#${phoneId})`} />
          <rect x="53" y="83" width="5" height="19" rx="2.5" fill={palette.soft} opacity="0.92" />
          <rect x="162" y="83" width="5" height="19" rx="2.5" fill={palette.soft} opacity="0.92" />

          {/* Glossy expressive eyes */}
          <ellipse cx="92" cy="90" rx="11.5" ry="12" fill="#FAF6F0" />
          <ellipse cx="128" cy="90" rx="11.5" ry="12" fill="#FAF6F0" />
          <circle cx="92" cy="90" r="6.8" fill={palette.headBottom} />
          <circle cx="128" cy="90" r="6.8" fill={palette.headBottom} />
          <circle cx="92" cy="90" r="4.2" fill={palette.iris} />
          <circle cx="128" cy="90" r="4.2" fill={palette.iris} />
          <circle cx="89.6" cy="87.2" r="2.2" fill="#FFFFFF" />
          <circle cx="125.6" cy="87.2" r="2.2" fill="#FFFFFF" />

          {/* Nose */}
          <path
            d="M105 104 Q110 101.5 115 104 Q112.5 109.5 110 110 Q107.5 109.5 105 104 Z"
            fill={palette.accent}
          />

          {/* Expressive mouth */}
          {effectiveState === "speaking" ? (
            <ellipse cx="110" cy="115" rx="6" ry="4.2" fill={palette.headBottom} />
          ) : (
            <path
              d="M103 113.5 Q106.8 117.5 110 113.5 Q113.2 117.5 117 113.5"
              stroke={palette.headBottom}
              strokeWidth="2.2"
              strokeLinecap="round"
              fill="none"
            />
          )}

          {/* Thinking sparkles */}
          {effectiveState === "thinking" && (
            <g fill={palette.accent} className="motion-safe:animate-pulse">
              <path d="M170 36 L173 43 L180 46 L173 49 L170 56 L167 49 L160 46 L167 43 Z" />
              <circle cx="154" cy="28" r="3" />
            </g>
          )}
        </svg>

        {isYou && (
          <span className="absolute -top-1.5 -right-1.5 rounded-full bg-[#0B2545] px-2 py-0.5 text-[9px] font-bold text-[#FAF6F0] shadow-xs">
            You
          </span>
        )}
      </div>

      <span
        className={`rounded-full border px-2.5 py-0.5 text-[9px] font-bold tracking-wider uppercase ${palette.badge}`}
      >
        {palette.label}
      </span>
      <span className="max-w-[92px] truncate text-[11px] font-medium text-[#45515E]">
        {name}
      </span>
    </div>
  );
}
