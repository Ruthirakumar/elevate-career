import { useId } from "react";
import { cn } from "cn";

type LogoMarkProps = { size?: number; className?: string; title?: string };

/** Elevate brand mark: three rising steps on a blue→purple tile, with a teal "spark" of progress. */
export function LogoMark({ size = 36, className, title = "Elevate" }: LogoMarkProps) {
  const id = useId();
  const grad = `${id}-g`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      role="img"
      aria-label={title}
      className={cn("shrink-0", className)}
    >
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2563EB" />
          <stop offset="1" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill={`url(#${grad})`} />
      <rect x="8.5" y="23" width="6" height="9" rx="2" fill="#fff" fillOpacity="0.55" />
      <rect x="17" y="17" width="6" height="15" rx="2" fill="#fff" fillOpacity="0.8" />
      <rect x="25.5" y="11" width="6" height="21" rx="2" fill="#fff" />
      <path
        d="M10.5 17.5 L19.5 11.5 L23 14 L30 8.5"
        fill="none"
        stroke="#5EEAD4"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="30.5" cy="8.2" r="2.2" fill="#5EEAD4" />
    </svg>
  );
}

type LogoProps = {
  size?: "sm" | "md" | "lg";
  /** Show "Elevate Your Learning…" under the wordmark. */
  withTagline?: boolean;
  /** Use on dark/gradient backgrounds. */
  inverted?: boolean;
  className?: string;
};

const SIZES = {
  sm: { mark: 28, text: "text-lg" },
  md: { mark: 36, text: "text-xl" },
  lg: { mark: 48, text: "text-3xl" },
} as const;

export function Logo({ size = "md", withTagline = false, inverted = false, className }: LogoProps) {
  const s = SIZES[size];
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={s.mark} />
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-extrabold tracking-tight",
            s.text,
            inverted ? "text-white" : "text-foreground",
          )}
        >
          Elevate
        </span>
        {withTagline && (
          <span
            className={cn(
              "mt-1 text-[0.7rem] font-medium tracking-wide",
              inverted ? "text-white/80" : "text-muted-foreground",
            )}
          >
            Elevate Your Learning. Empower Your Future.
          </span>
        )}
      </span>
    </span>
  );
}
