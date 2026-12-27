import { useEffect, useRef, useState } from "react";

export type CompanionCatState = "idle" | "listening" | "thinking" | "speaking" | "error";

interface CompanionCatProps {
  state?: CompanionCatState;
  size?: number;
  trackCursor?: boolean;
  className?: string;
}

/**
 * Centerpiece animated CareerOS cat mascot in navy, beach blue, sky blue, and warm beige.
 * Reacts directly to real Companion session state (idle, listening, thinking, speaking, error).
 * Respects prefers-reduced-motion and disables cursor tracking on touch devices.
 */
export function CompanionCat({
  state = "idle",
  size = 240,
  trackCursor = true,
  className = "",
}: CompanionCatProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [look, setLook] = useState({ headX: 0, headY: 0, eyeX: 0, eyeY: 0 });
  const [blinking, setBlinking] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [happy, setHappy] = useState(false);
  const happyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (happyTimerRef.current !== null) window.clearTimeout(happyTimerRef.current);
    };
  }, []);

  const triggerPlayfulReaction = () => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    setHappy(true);
    if (happyTimerRef.current !== null) window.clearTimeout(happyTimerRef.current);
    happyTimerRef.current = window.setTimeout(() => setHappy(false), 750);
  };

  // Occasional natural blinking
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const interval = window.setInterval(() => {
      setBlinking(true);
      window.setTimeout(() => setBlinking(false), 160);
    }, 3900);

    return () => window.clearInterval(interval);
  }, []);

  // Lightweight desktop cursor-aware head & eye movement
  useEffect(() => {
    if (!trackCursor || typeof window === "undefined") return;
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const isCoarsePointer = window.matchMedia?.("(pointer: coarse)").matches;
    if (prefersReduced || isCoarsePointer) return;

    let rafId = 0;
    const onPointerMove = (event: PointerEvent) => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const el = svgRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = Math.max(-1, Math.min(1, (event.clientX - cx) / 360));
        const dy = Math.max(-1, Math.min(1, (event.clientY - cy) / 320));
        setLook({
          headX: dx * 4.5,
          headY: dy * 3.0,
          eyeX: dx * 3.4,
          eyeY: dy * 2.5,
        });
      });
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [trackCursor]);

  const activeEyeX = state === "thinking" ? 2.2 : look.eyeX;
  const activeEyeY = state === "thinking" ? -2.8 : look.eyeY;
  const headRotate = state === "error" ? -3.5 : happy ? 2.2 : look.headX * 1.15;
  const headLift = happy ? -3.5 : hovered && state === "idle" ? -1.5 : 0;
  const headTransform = `translate(${look.headX.toFixed(2)}, ${(look.headY + headLift).toFixed(2)}) rotate(${headRotate.toFixed(2)} 110 92)`;
  const eyeTransform = `translate(${activeEyeX.toFixed(2)}, ${activeEyeY.toFixed(2)})`;

  const haloColor =
    state === "error"
      ? "#B42318"
      : state === "listening"
        ? "#2E6F9E"
        : state === "speaking"
          ? "#1E5F8A"
          : "#88B6D6";

  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox="0 0 220 220"
      fill="none"
      role="img"
      aria-label={`CareerOS cat companion is ${state}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={triggerPlayfulReaction}
      className={`cursor-pointer select-none transition-transform duration-200 ${happy ? "scale-[1.03]" : ""} ${className}`}
    >
      <defs>
        <radialGradient id="cat-ambient-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={haloColor} stopOpacity={state === "listening" || state === "speaking" ? "0.26" : "0.16"} />
          <stop offset="70%" stopColor="#DCEBF5" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#FAF6F0" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="cat-body-grad" x1="70" y1="115" x2="150" y2="195" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#12345C" />
          <stop offset="100%" stopColor="#0B2545" />
        </linearGradient>
        <linearGradient id="cat-head-grad" x1="72" y1="45" x2="148" y2="132" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#163B66" />
          <stop offset="100%" stopColor="#0B2545" />
        </linearGradient>
        <linearGradient id="cat-phone-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3B82B5" />
          <stop offset="100%" stopColor="#245A82" />
        </linearGradient>
      </defs>

      {/* Soft ambient background halo */}
      <circle cx="110" cy="116" r="96" fill="url(#cat-ambient-halo)" />

      {/* Ground shadow */}
      <ellipse cx="110" cy="189" rx="54" ry="9" fill="#0B2545" opacity="0.11" />

      {/* State rings: Listening */}
      {state === "listening" && (
        <>
          <circle cx="110" cy="108" r="76" stroke="#2E6F9E" strokeWidth="1.8" opacity="0.35">
            <animate attributeName="r" values="72;92;72" dur="2.1s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.45;0.05;0.45" dur="2.1s" repeatCount="indefinite" />
          </circle>
          <circle cx="110" cy="108" r="84" stroke="#2E6F9E" strokeWidth="1.2" strokeDasharray="8 6" opacity="0.45">
            <animateTransform attributeName="transform" type="rotate" from="0 110 108" to="360 110 108" dur="14s" repeatCount="indefinite" />
          </circle>
        </>
      )}

      {/* State waves: Speaking */}
      {state === "speaking" && (
        <g stroke="#2E6F9E" strokeWidth="2.4" strokeLinecap="round" opacity="0.72">
          <path d="M40 82 Q30 96 40 110">
            <animate attributeName="opacity" values="0.25;0.9;0.25" dur="1.1s" repeatCount="indefinite" />
          </path>
          <path d="M29 74 Q14 96 29 118">
            <animate attributeName="opacity" values="0.1;0.65;0.1" dur="1.1s" begin="0.2s" repeatCount="indefinite" />
          </path>
          <path d="M180 82 Q190 96 180 110">
            <animate attributeName="opacity" values="0.25;0.9;0.25" dur="1.1s" repeatCount="indefinite" />
          </path>
          <path d="M191 74 Q206 96 191 118">
            <animate attributeName="opacity" values="0.1;0.65;0.1" dur="1.1s" begin="0.2s" repeatCount="indefinite" />
          </path>
        </g>
      )}

      {/* Gentle tail with subtle sway */}
      <path
        d="M142 178 C176 178 184 148 164 137 C157 133 153 139 156 144"
        stroke="#0B2545"
        strokeWidth="12"
        strokeLinecap="round"
      >
        <animateTransform
          attributeName="transform"
          type="rotate"
          values="0 142 178;4 142 178;0 142 178;-2 142 178;0 142 178"
          dur="5.5s"
          repeatCount="indefinite"
        />
      </path>

      {/* Seated body with gentle breathing */}
      <g>
        <animateTransform
          attributeName="transform"
          type="scale"
          additive="sum"
          values="1 1;1 1.015;1 1"
          dur="4.4s"
          repeatCount="indefinite"
        />
        <path
          d="M72 184 C72 140 82 120 110 120 C138 120 148 140 148 184 C148 188 144 190 140 190 L80 190 C76 190 72 188 72 184 Z"
          fill="url(#cat-body-grad)"
        />
        {/* Warm beige chest patch */}
        <path
          d="M93 188 C93 156 99 138 110 138 C121 138 127 156 127 188 Z"
          fill="#FAF6F0"
        />
        {/* Subtle navy collar band + blue charm */}
        <path d="M84 127 Q110 138 136 127" stroke="#2E6F9E" strokeWidth="5.5" strokeLinecap="round" />
        <circle cx="110" cy="136" r="4.5" fill="#DCEBF5" stroke="#2E6F9E" strokeWidth="1.8" />
        {/* Neat seated front paws */}
        <ellipse cx="95" cy="187" rx="11" ry="6.5" fill="#163B66" />
        <ellipse cx="125" cy="187" rx="11" ry="6.5" fill="#163B66" />
        <ellipse cx="95" cy="186" rx="6" ry="3.2" fill="#DCEBF5" opacity="0.28" />
        <ellipse cx="125" cy="186" rx="6" ry="3.2" fill="#DCEBF5" opacity="0.28" />
      </g>

      {/* Head assembly */}
      <g transform={headTransform}>
        <animateTransform
          attributeName="transform"
          type="translate"
          additive="sum"
          values={state === "speaking" ? "0 0;0 -2.5;0 0" : "0 0;0 -1.2;0 0"}
          dur={state === "speaking" ? "0.65s" : "4.4s"}
          repeatCount="indefinite"
        />

        {/* Ears */}
        <path d="M72 78 L66 36 L98 62 Z" fill="#0B2545" stroke="#0B2545" strokeWidth="3" strokeLinejoin="round" />
        <path d="M76 72 L72 47 L93 64 Z" fill="#EFE6D8" />
        <path d="M148 78 L154 36 L122 62 Z" fill="#0B2545" stroke="#0B2545" strokeWidth="3" strokeLinejoin="round" />
        <path d="M144 72 L148 47 L127 64 Z" fill="#EFE6D8" />

        {/* Headphone arch */}
        <path
          d="M58 92 C58 46 162 46 162 92"
          stroke="url(#cat-phone-grad)"
          strokeWidth="8.5"
          strokeLinecap="round"
        />

        {/* Head */}
        <ellipse cx="110" cy="92" rx="46" ry="39" fill="url(#cat-head-grad)" />
        {/* Warm cream lower cheek/muzzle highlight + soft friendly blush */}
        <ellipse cx="110" cy="109" rx="22" ry="14" fill="#FAF6F0" opacity="0.96" />
        <ellipse cx="81" cy="104" rx="6.5" ry="3.8" fill="#DCEBF5" opacity={happy || hovered ? "0.7" : "0.4"} />
        <ellipse cx="139" cy="104" rx="6.5" ry="3.8" fill="#DCEBF5" opacity={happy || hovered ? "0.7" : "0.4"} />

        {/* Subtle whiskers */}
        <g stroke="#DCEBF5" strokeWidth="1.6" strokeLinecap="round" opacity="0.55">
          <line x1="76" y1="102" x2="58" y2="99" />
          <line x1="76" y1="109" x2="57" y2="112" />
          <line x1="144" y1="102" x2="162" y2="99" />
          <line x1="144" y1="109" x2="163" y2="112" />
        </g>

        {/* Headphone ear cups */}
        <rect x="48" y="75" width="19" height="35" rx="9" fill="url(#cat-phone-grad)" />
        <rect x="153" y="75" width="19" height="35" rx="9" fill="url(#cat-phone-grad)" />
        <rect x="53" y="83" width="5" height="19" rx="2.5" fill="#DCEBF5" opacity="0.9" />
        <rect x="162" y="83" width="5" height="19" rx="2.5" fill="#DCEBF5" opacity="0.9" />

        {/* Eyes */}
        {happy ? (
          <g stroke="#FAF6F0" strokeWidth="4" strokeLinecap="round" fill="none">
            <path d="M84 93 Q92 84 100 93" />
            <path d="M120 93 Q128 84 136 93" />
          </g>
        ) : blinking ? (
          <g stroke="#FAF6F0" strokeWidth="3.8" strokeLinecap="round">
            <path d="M84 91 Q92 95 100 91" />
            <path d="M120 91 Q128 95 136 91" />
          </g>
        ) : (
          <>
            <ellipse cx="92" cy="90" rx="11.5" ry="12" fill="#FAF6F0" />
            <ellipse cx="128" cy="90" rx="11.5" ry="12" fill="#FAF6F0" />
            <g transform={eyeTransform}>
              <circle cx="92" cy="90" r="6.8" fill="#0B2545" />
              <circle cx="128" cy="90" r="6.8" fill="#0B2545" />
              <circle cx="92" cy="90" r="4.2" fill="#1D4E78" />
              <circle cx="128" cy="90" r="4.2" fill="#1D4E78" />
              <circle cx="89.6" cy="87.2" r="2.2" fill="#FFFFFF" />
              <circle cx="125.6" cy="87.2" r="2.2" fill="#FFFFFF" />
            </g>
            {/* Subtle error brow tilt */}
            {state === "error" && (
              <g stroke="#DCEBF5" strokeWidth="2.6" strokeLinecap="round">
                <line x1="82" y1="76" x2="99" y2="79" />
                <line x1="138" y1="76" x2="121" y2="79" />
              </g>
            )}
          </>
        )}

        {/* Nose */}
        <path d="M105 104 Q110 101.5 115 104 Q112.5 109.5 110 110 Q107.5 109.5 105 104 Z" fill="#2E6F9E" />

        {/* Expressive mouth */}
        {state === "speaking" ? (
          <ellipse cx="110" cy="115" rx="6" ry="4" fill="#0B2545">
            <animate attributeName="ry" values="2;5.2;2.8;4.5;2" dur="0.55s" repeatCount="indefinite" />
          </ellipse>
        ) : state === "error" ? (
          <path d="M103 117 Q110 113 117 117" stroke="#0B2545" strokeWidth="2.2" strokeLinecap="round" />
        ) : (
          <path d="M103 113.5 Q106.8 117.5 110 113.5 Q113.2 117.5 117 113.5" stroke="#0B2545" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        )}
      </g>

      {/* Thinking sparkles */}
      {state === "thinking" && (
        <g fill="#2E6F9E">
          <path d="M168 38 L171 45 L178 48 L171 51 L168 58 L165 51 L158 48 L165 45 Z">
            <animate attributeName="opacity" values="0.3;1;0.3" dur="1.4s" repeatCount="indefinite" />
          </path>
          <circle cx="152" cy="30" r="3">
            <animate attributeName="opacity" values="0.9;0.25;0.9" dur="1.4s" begin="0.3s" repeatCount="indefinite" />
          </circle>
        </g>
      )}
    </svg>
  );
}
