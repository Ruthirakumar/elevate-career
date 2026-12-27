import { SUBJECT_THEMES, type SubjectThemeKey } from "@/lib/subject-theme";
import { cn } from "@/lib/utils";
import { SectionHeading } from "./section-heading";

const SUBJECTS: { name: string; theme: SubjectThemeKey; summary: string; topics: string[] }[] = [
  {
    name: "Mathematics",
    theme: "maths",
    summary: "Number skills through to multi-step problem solving.",
    topics: ["Fractions", "Percentages", "Ratio", "Algebra", "Geometry", "Word problems"],
  },
  {
    name: "English",
    theme: "english",
    summary: "Reading with understanding and writing with precision.",
    topics: ["Comprehension", "Grammar", "Vocabulary", "Spelling", "Punctuation", "Cloze"],
  },
  {
    name: "Verbal Reasoning",
    theme: "verbal",
    summary: "Spotting patterns and logic in words, letters and numbers.",
    topics: ["Word relationships", "Letter sequences", "Codes", "Classification", "Logic"],
  },
  {
    name: "Non-Verbal Reasoning",
    theme: "nonverbal",
    summary: "Thinking visually about shapes, space and sequences.",
    topics: ["Shape patterns", "Matrices", "Odd one out", "Rotations", "Reflections"],
  },
];

export function SubjectsSection() {
  return (
    <section id="subjects" className="scroll-mt-20 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Subjects"
          title="Everything the 11+ asks for, in one place"
          description="Four subjects, broken into clear topics. Formats vary between schools and regions, so Elevate lets you focus on the areas your child's tests cover."
        />

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {SUBJECTS.map((s) => {
            const theme = SUBJECT_THEMES[s.theme];
            const Icon = theme.icon;
            return (
              <article
                key={s.name}
                className="flex flex-col rounded-2xl bg-white p-6 shadow-card ring-1 ring-slate-900/5 transition-shadow hover:shadow-card-hover"
              >
                <span
                  className={cn(
                    "flex size-12 items-center justify-center rounded-2xl",
                    theme.softBg,
                    theme.text,
                  )}
                >
                  <Icon className="size-6" aria-hidden />
                </span>
                <h3 className="mt-5 text-lg font-semibold">{s.name}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.summary}</p>
                <ul className="mt-5 flex flex-wrap gap-1.5">
                  {s.topics.map((t) => (
                    <li
                      key={t}
                      className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-slate-600"
                    >
                      {t}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
