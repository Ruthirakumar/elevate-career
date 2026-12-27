import { cn } from "cn";

type ProgressRingProps = {
  /** 0–100 */
  value: number;
  size?: number;
  stroke?: number;
  /** Ring colour (hex or CSS var). */
  color?: string;
  trackColor?: string;
  label?: string;
  className?: string;
  children?: React.ReactNode;
};

/** Circular progress indicator (as in the homework cards of the student dashboard). */
export function ProgressRing({
  value,
  size = 72,
  stroke = 8,
  color = "var(--brand-blue)",
  trackColor = "var(--muted)",
  label,
  className,
  children,
}: ProgressRingProps) {
  const v = Math.min(100, Math.max(0, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div
      className={cn("relative inline-grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
      aria-label={label}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={trackColor} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-sm font-bold tabular-nums text-foreground">
        {children ?? `${Math.round(v)}%`}
      </span>
    </div>
  );
}
