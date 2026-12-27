import {
  Award,
  BarChart3,
  CalendarCheck,
  FileDown,
  Gamepad2,
  ListChecks,
  Timer,
  TrendingDown,
  Users,
} from "lucide-react";
import { SectionHeading } from "./section-heading";

const STUDENT = [
  {
    icon: Gamepad2,
    title: "Feels like progress, not homework",
    text: "Streaks, stars and achievements reward steady effort.",
  },
  {
    icon: ListChecks,
    title: "Instant feedback",
    text: "Every answer is marked straight away, with a clear explanation.",
  },
  {
    icon: Timer,
    title: "Exam-ready",
    text: "Timed mock exams with question flags and a review screen.",
  },
];

const PARENT = [
  {
    icon: Users,
    title: "All your children, one account",
    text: "Create a profile and login for each child. No child email address needed.",
  },
  {
    icon: BarChart3,
    title: "See progress at a glance",
    text: "Subject scores, time spent and mock results over time.",
  },
  {
    icon: TrendingDown,
    title: "Know where to help",
    text: "Weak topics are highlighted with suggested next steps.",
  },
  {
    icon: CalendarCheck,
    title: "Plan the week",
    text: "Set study plans and assign tasks your child sees on their dashboard.",
  },
  {
    icon: FileDown,
    title: "Progress reports",
    text: "Download a PDF summary to keep or share with a tutor.",
  },
  {
    icon: Award,
    title: "Celebrate milestones",
    text: "See the achievements your child has unlocked.",
  },
];

function FeatureList({ items, tone }: { items: typeof STUDENT; tone: string }) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2">
      {items.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex gap-4">
          <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
            <Icon className="size-5" aria-hidden />
          </span>
          <div>
            <h4 className="font-semibold">{title}</h4>
            <p className="mt-0.5 text-sm text-muted-foreground">{text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function AudienceSection() {
  return (
    <section id="parents" className="scroll-mt-20 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6">
        <SectionHeading
          eyebrow="For children and parents"
          title="Fun for children. Clear for parents."
          description="Children get an encouraging space to learn. Parents get the full picture without hovering."
          className="mb-12"
        />

        <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
          <div className="rounded-3xl bg-gradient-to-br from-brand-purple/10 via-white to-brand-blue/10 p-8 ring-1 ring-slate-900/5">
            <p className="text-sm font-semibold text-brand-purple">For children</p>
            <h3 className="mt-1 text-2xl font-bold">Their own learning space</h3>
            <div className="mt-6">
              <ul className="grid gap-5">
                {STUDENT.map(({ icon: Icon, title, text }) => (
                  <li key={title} className="flex gap-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-purple/10 text-brand-purple">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div>
                      <h4 className="font-semibold">{title}</h4>
                      <p className="mt-0.5 text-sm text-muted-foreground">{text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-3xl bg-white p-8 shadow-card ring-1 ring-slate-900/5">
            <p className="text-sm font-semibold text-primary">For parents</p>
            <h3 className="mt-1 text-2xl font-bold">Support without the guesswork</h3>
            <div className="mt-6">
              <FeatureList items={PARENT} tone="bg-brand-blue/10 text-brand-blue" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
