import { useEffect, useRef } from "react";

const DOT_SPACING = 24;
const BASE_RADIUS = 1.1;
const MAX_EXTRA_RADIUS = 1.25;
const SPOTLIGHT_RADIUS = 240;
const TRAIL_RADIUS = 330;

interface LiquidGlassBackgroundProps {
  /** "light" (default) for ivory pages; "dark" for deep-navy brand panels. */
  variant?: "light" | "dark";
  /** When true, positions absolutely inside its nearest relative parent instead of fixed to viewport. */
  scoped?: boolean;
}

/**
 * Interactive dotted-grid + soft beach-blue/sandy-ivory ambient glow drawn on a HiDPI canvas.
 * Pauses the requestAnimationFrame loop when idle or when the tab is hidden.
 * Static fallback on touch-only devices and prefers-reduced-motion.
 */
export function LiquidGlassBackground({
  variant = "light",
  scoped = false,
}: LiquidGlassBackgroundProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isDark = variant === "dark";

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isTouchOnly =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(hover: none) and (pointer: coarse)").matches;

    const staticOnly = prefersReducedMotion || isTouchOnly;

    let width = scoped ? wrapper.clientWidth : window.innerWidth;
    let height = scoped ? wrapper.clientHeight : window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    let targetX = width * 0.5;
    let targetY = height * 0.34;
    let primaryX = targetX;
    let primaryY = targetY;
    let trailX = targetX;
    let trailY = targetY;
    let targetAlpha = 0;
    let currentAlpha = 0;
    let rafId = 0;

    const draw = (
      px: number,
      py: number,
      tx: number,
      ty: number,
      strength: number,
    ) => {
      ctx.clearRect(0, 0, width, height);

      if (strength > 0.01) {
        const secondary = ctx.createRadialGradient(tx, ty, 0, tx, ty, TRAIL_RADIUS);
        if (isDark) {
          secondary.addColorStop(0, `rgba(139, 186, 217, ${0.14 * strength})`);
          secondary.addColorStop(0.55, `rgba(46, 111, 158, ${0.08 * strength})`);
          secondary.addColorStop(1, "rgba(11, 37, 69, 0)");
        } else {
          secondary.addColorStop(0, `rgba(139, 186, 217, ${0.18 * strength})`);
          secondary.addColorStop(0.55, `rgba(220, 235, 245, ${0.12 * strength})`);
          secondary.addColorStop(1, "rgba(250, 246, 240, 0)");
        }
        ctx.fillStyle = secondary;
        ctx.fillRect(0, 0, width, height);

        const primary = ctx.createRadialGradient(px, py, 0, px, py, SPOTLIGHT_RADIUS * 1.1);
        if (isDark) {
          primary.addColorStop(0, `rgba(139, 186, 217, ${0.22 * strength})`);
          primary.addColorStop(0.45, `rgba(46, 111, 158, ${0.14 * strength})`);
          primary.addColorStop(1, "rgba(11, 37, 69, 0)");
        } else {
          primary.addColorStop(0, `rgba(46, 111, 158, ${0.15 * strength})`);
          primary.addColorStop(0.45, `rgba(139, 186, 217, ${0.12 * strength})`);
          primary.addColorStop(1, "rgba(250, 246, 240, 0)");
        }
        ctx.fillStyle = primary;
        ctx.fillRect(0, 0, width, height);
      }

      const startX = (width % DOT_SPACING) / 2;
      const startY = (height % DOT_SPACING) / 2;
      const radiusSq = SPOTLIGHT_RADIUS * SPOTLIGHT_RADIUS;

      ctx.beginPath();
      ctx.fillStyle = isDark ? "rgba(220, 235, 245, 0.16)" : "rgba(11, 37, 69, 0.13)";

      const litDots: Array<{ x: number; y: number; intensity: number }> = [];

      for (let y = startY; y <= height; y += DOT_SPACING) {
        for (let x = startX; x <= width; x += DOT_SPACING) {
          const dx = x - px;
          const dy = y - py;
          const distSq = dx * dx + dy * dy;

          if (strength > 0.01 && distSq < radiusSq) {
            const norm = 1 - Math.sqrt(distSq) / SPOTLIGHT_RADIUS;
            const eased = norm * norm * (3 - 2 * norm) * strength;
            litDots.push({ x, y, intensity: eased });
          } else {
            ctx.moveTo(x + BASE_RADIUS, y);
            ctx.arc(x, y, BASE_RADIUS, 0, Math.PI * 2);
          }
        }
      }
      ctx.fill();

      for (const dot of litDots) {
        const r = BASE_RADIUS + MAX_EXTRA_RADIUS * dot.intensity;
        if (isDark) {
          const alpha = 0.24 + 0.66 * dot.intensity;
          ctx.beginPath();
          ctx.fillStyle = `rgba(139, 186, 217, ${alpha})`;
          ctx.arc(dot.x, dot.y, r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const alpha = 0.2 + 0.72 * dot.intensity;
          const red = Math.round(46 + (92 - 46) * dot.intensity);
          const green = Math.round(111 + (168 - 111) * dot.intensity);
          const blue = Math.round(158 + (214 - 158) * dot.intensity);

          ctx.beginPath();
          ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, ${alpha})`;
          ctx.arc(dot.x, dot.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = () => {
      rafId = 0;
      if (document.hidden) return;

      primaryX += (targetX - primaryX) * 0.14;
      primaryY += (targetY - primaryY) * 0.14;
      trailX += (targetX - trailX) * 0.055;
      trailY += (targetY - trailY) * 0.055;
      currentAlpha += (targetAlpha - currentAlpha) * 0.09;

      draw(primaryX, primaryY, trailX, trailY, currentAlpha);

      const settled =
        Math.abs(targetX - primaryX) < 0.2 &&
        Math.abs(targetY - primaryY) < 0.2 &&
        Math.abs(targetX - trailX) < 0.25 &&
        Math.abs(targetY - trailY) < 0.25 &&
        Math.abs(targetAlpha - currentAlpha) < 0.008;

      if (!settled) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      if (staticOnly || document.hidden || rafId) return;
      rafId = window.requestAnimationFrame(tick);
    };

    const resize = () => {
      width = scoped ? wrapper.clientWidth : window.innerWidth;
      height = scoped ? wrapper.clientHeight : window.innerHeight;
      if (width === 0 || height === 0) return;

      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      draw(primaryX, primaryY, trailX, trailY, staticOnly ? 0 : currentAlpha);
    };

    const handlePointer = (event: MouseEvent | PointerEvent) => {
      if (scoped) {
        const rect = wrapper.getBoundingClientRect();
        const inside =
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom;
        if (!inside) {
          targetAlpha = 0;
          startLoop();
          return;
        }
        targetX = event.clientX - rect.left;
        targetY = event.clientY - rect.top;
      } else {
        targetX = event.clientX;
        targetY = event.clientY;
      }
      targetAlpha = 1;
      startLoop();
    };

    const handleLeave = () => {
      targetAlpha = 0;
      startLoop();
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else if (!staticOnly && targetAlpha > 0) {
        startLoop();
      }
    };

    resize();
    window.addEventListener("resize", resize);

    if (!staticOnly) {
      window.addEventListener("pointermove", handlePointer, { passive: true });
      window.addEventListener("mousemove", handlePointer, { passive: true });
      document.addEventListener("mouseleave", handleLeave);
      document.addEventListener("visibilitychange", handleVisibility);
    }

    return () => {
      stopLoop();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", handlePointer);
      window.removeEventListener("mousemove", handlePointer);
      document.removeEventListener("mouseleave", handleLeave);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [scoped, variant]);

  const positionClass = scoped ? "absolute inset-0" : "fixed inset-0";
  const baseBgClass = variant === "dark" ? "bg-transparent" : "bg-[#FAF6F0]";

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      className={`pointer-events-none ${positionClass} z-0 overflow-hidden ${baseBgClass}`}
    >
      {variant === "light" && (
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 80% 52% at 50% 0%, rgba(139,186,217,0.28), rgba(220,235,245,0.16) 46%, rgba(250,246,240,0) 82%), radial-gradient(ellipse 65% 45% at 88% 92%, rgba(46,111,158,0.12), rgba(220,235,245,0.14) 50%, rgba(250,246,240,0) 78%)",
          }}
        />
      )}
      <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" />
    </div>
  );
}
