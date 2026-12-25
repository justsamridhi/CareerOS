import logoMark from "../../logo.png";

interface BrandLogoProps {
  size?: "sm" | "md";
  showWordmark?: boolean;
}

export function BrandLogo({ size = "md", showWordmark = true }: BrandLogoProps) {
  const heightClass = size === "sm" ? "h-7" : "h-8";
  const textClass = size === "sm" ? "text-base" : "text-lg";

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <img
        src={logoMark}
        alt="CareerOS logo"
        className={`${heightClass} w-auto object-contain`}
        draggable={false}
      />
      {showWordmark && (
        <span className={`${textClass} font-semibold tracking-tight text-[#0B2545]`}>
          Career<span className="text-[#2E6F9E]">OS</span>
        </span>
      )}
    </span>
  );
}

