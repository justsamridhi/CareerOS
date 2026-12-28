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
 * Original CareerOS debate cat artwork (inspired by the Companion cat mascot).
 * - Blue cat with "FOR" label for the proposition side.
 * - Red cat with "AGAINST" label for the opposition side.
 * - Warm neutral cat with "MODERATOR" label for the moderator.
 * Gently animates for speaking/listening/thinking and respects prefers-reduced-motion.
 */
export function DebateCatAvatar({
  side,
  name,
  state,
  isSpeaking = false,
  isYou = false,
  size = 52,
}: DebateCatAvatarProps) {
  const effectiveState: DebateCatState = state ?? (isSpeaking ? "speaking" : "idle");

  const palette =
    side === "for"
      ? {
          body: "#2E6F9E",
          soft: "#DCEBF5",
          ear: "#8BBAD9",
          badge: "bg-[#DCEBF5] text-[#0B2545] border-[#2E6F9E]/30",
          ring: "ring-[#2E6F9E]/45",
          label: "FOR",
        }
      : side === "against"
        ? {
            body: "#B42318",
            soft: "#FDECEC",
            ear: "#F0A8A2",
            badge: "bg-[#FDECEC] text-[#7A271A] border-[#B42318]/30",
            ring: "ring-[#B42318]/40",
            label: "AGAINST",
          }
        : {
            body: "#45515E",
            soft: "#F2EDE4",
            ear: "#CBD5E1",
            badge: "bg-[#FAF6F0] text-[#45515E] border-[#0B2545]/20",
            ring: "ring-[#0B2545]/25",
            label: "MODERATOR",
          };

  const activeMotion =
    effectiveState === "speaking"
      ? `motion-safe:animate-pulse ring-2 ${palette.ring}`
      : effectiveState === "listening"
        ? "ring-2 ring-emerald-500/45"
        : effectiveState === "thinking"
          ? "motion-safe:animate-pulse ring-2 ring-amber-400/50"
          : "";

  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <div className={`relative rounded-full p-0.5 transition-all ${activeMotion}`}>
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          role="img"
          aria-label={`${name} (${palette.label}) is ${effectiveState}`}
          className={
            effectiveState === "speaking" ? "motion-safe:scale-105 transition-transform" : ""
          }
        >
          <circle cx="32" cy="34" r="24" fill={palette.soft} />
          {/* Ears */}
          <path d="M16 26 L19 10 L30 20 Z" fill={palette.body} />
          <path d="M19 22 L20.5 14 L26.5 20 Z" fill={palette.ear} />
          <path d="M48 26 L45 10 L34 20 Z" fill={palette.body} />
          <path d="M45 22 L43.5 14 L37.5 20 Z" fill={palette.ear} />
          {/* Head */}
          <ellipse cx="32" cy="36" rx="20" ry="17" fill={palette.body} />
          {/* Eyes */}
          <circle cx="25" cy="34" r="2.6" fill="#FAF6F0" />
          <circle cx="39" cy="34" r="2.6" fill="#FAF6F0" />
          <circle cx="25.5" cy="34" r="1.2" fill="#0B2545" />
          <circle cx="39.5" cy="34" r="1.2" fill="#0B2545" />
          {/* Nose & expression */}
          <path d="M30 39 L34 39 L32 41.5 Z" fill="#FAF6F0" />
          {effectiveState === "speaking" ? (
            <ellipse cx="32" cy="44" rx="3" ry="2.2" fill="#FAF6F0" />
          ) : (
            <path
              d="M28 43 Q32 46 36 43"
              stroke="#FAF6F0"
              strokeWidth="1.6"
              fill="none"
              strokeLinecap="round"
            />
          )}
        </svg>
        {isYou && (
          <span className="absolute -top-1 -right-1 rounded-full bg-[#0B2545] px-1.5 py-0.5 text-[8px] font-bold text-[#FAF6F0]">
            You
          </span>
        )}
      </div>
      <span
        className={`rounded-full border px-2 py-0.5 text-[8px] font-bold tracking-wider uppercase ${palette.badge}`}
      >
        {palette.label}
      </span>
      <span className="max-w-[78px] truncate text-[10px] font-medium text-[#45515E]">
        {name}
      </span>
    </div>
  );
}
