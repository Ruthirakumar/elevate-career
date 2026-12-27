import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  PenLine,
  ScanSearch,
  Sparkles,
  Target,
  UserCheck,
} from "lucide-react";
import { SectionHeading } from "./section-heading";

const STEPS = [
  {
    icon: BookOpen,
    title: "Learn",
    text: "Short, friendly lessons explain each topic with worked examples before any practice begins.",
    color: "text-brand-blue bg-brand-blue/10",
  },
  {
    icon: PenLine,
    title: "Practise",
    text: "Topic quizzes adapt to your child's level and avoid repeating questions they've seen recently.",
    color: "text-[#0f766e] bg-brand-teal/10",
  },
  {
    icon: Target,
    title: "Test",
    text: "Timed mock exams build stamina and exam technique, with a full breakdown afterwards.",
    color: "text-brand-purple bg-brand-purple/10",
  },
  {
    icon: Sparkles,
    title: "Improve",
    text: "Weak topics are spotted automatically and turned into a simple plan for the week ahead.",
    color: "text-[#b45309] bg-brand-amber/10",
  },
];

const QUALITY = [
  {
    icon: Sparkles,
    title: "Drafted",
    text: "Questions are drafted with AI to a strict format for each topic and level.",
  },
  {
    icon: ScanSearch,
    title: "Checked",
    text: "Automatic checks confirm the answer, the options and the explanation agree, and remove near-duplicates.",
  },
  {
    icon: UserCheck,
    title: "Reviewed",
    text: "A person reads, edits and approves every question before it is published.",
  },
  {
    icon: CheckCircle2,
    title: "Published",
    text: "Only approved questions ever reach your child.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-20 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="How it works"
          title="A simple routine that builds real confidence"
          description="Little and often works best. Each session takes 15 to 30 minutes."
        />

        <ol className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ icon: Icon, title, text, color }, i) => (
            <li
              key={title}
              className="relative rounded-2xl bg-background p-6 ring-1 ring-slate-900/5"
            >
              <div className="flex items-center justify-between">
                <span className={`flex size-11 items-center justify-center rounded-xl ${color}`}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="text-4xl font-extrabold text-slate-200" aria-hidden>
                  {i + 1}
                </span>
              </div>
              <h3 className="mt-5 text-lg font-semibold">
                <span className="sr-only">Step {i + 1}: </span>
                {title}
              </h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>

        <div className="mt-16 overflow-hidden rounded-3xl bg-slate-900 text-white">
          <div className="grid gap-10 p-8 sm:p-10 lg:grid-cols-[1fr_1.4fr] lg:items-center">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-medium">
                <ClipboardCheck className="size-4 text-teal-300" aria-hidden />
                Question quality
              </span>
              <h3 className="text-2xl font-bold sm:text-3xl">
                Every question is checked before your child sees it
              </h3>
              <p className="text-slate-300">
                AI helps us write a large bank of questions, but it never decides what children see.
                Each question passes automatic checks and a human review first.
              </p>
            </div>
            <ol className="grid gap-4 sm:grid-cols-2">
              {QUALITY.map(({ icon: Icon, title, text }, i) => (
                <li key={title} className="rounded-2xl bg-white/5 p-5 ring-1 ring-white/10">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-lg bg-white/10">
                      <Icon className="size-4 text-teal-300" aria-hidden />
                    </span>
                    <h4 className="font-semibold">
                      <span className="text-slate-400">{i + 1}.</span> {title}
                    </h4>
                  </div>
                  <p className="mt-3 text-sm text-slate-300">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
