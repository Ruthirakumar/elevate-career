import { Calculator, BookOpenText, Puzzle, Shapes, GraduationCap, type LucideIcon } from "lucide-react";

/**
 * Visual identity per subject. The subject list itself lives in the database
 * (admin-configurable); this only maps a subject's `theme` key to colours/icon.
 * Unknown keys fall back to `default`, so admins can add subjects freely.
 */
export type SubjectThemeKey = "maths" | "english" | "verbal" | "nonverbal" | "default";

export type SubjectTheme = {
  icon: LucideIcon;
  /** Hex for SVG/Recharts. */
  color: string;
  /** Tailwind classes. */
  text: string;
  softBg: string;
  bar: string;
};

export const SUBJECT_THEMES: Record<SubjectThemeKey, SubjectTheme> = {
  maths: { icon: Calculator, color: "#2563EB", text: "text-brand-blue", softBg: "bg-brand-blue/10", bar: "bg-brand-blue" },
  english: { icon: BookOpenText, color: "#14B8A6", text: "text-[#0f766e]", softBg: "bg-brand-teal/10", bar: "bg-brand-teal" },
  verbal: { icon: Puzzle, color: "#8B5CF6", text: "text-brand-purple", softBg: "bg-brand-purple/10", bar: "bg-brand-purple" },
  nonverbal: { icon: Shapes, color: "#F59E0B", text: "text-[#b45309]", softBg: "bg-brand-amber/10", bar: "bg-brand-amber" },
  default: { icon: GraduationCap, color: "#64748B", text: "text-muted-foreground", softBg: "bg-muted", bar: "bg-slate-500" },
};

export function subjectTheme(key: string | null | undefined): SubjectTheme {
  return SUBJECT_THEMES[(key as SubjectThemeKey) ?? "default"] ?? SUBJECT_THEMES.default;
}
