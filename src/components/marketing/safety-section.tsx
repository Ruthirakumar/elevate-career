import { EyeOff, KeyRound, Lock, UserRoundCheck } from "lucide-react";
import { SectionHeading } from "./section-heading";

const POINTS = [
  {
    icon: UserRoundCheck,
    title: "Parents stay in control",
    text: "Parents create and manage each child's account. Children can't sign themselves up.",
  },
  {
    icon: KeyRound,
    title: "Only what we need",
    text: "For a child we store a first name or nickname, year group and target region. No email, no photo.",
  },
  {
    icon: EyeOff,
    title: "Nothing public",
    text: "No public profiles, no messaging and no leaderboards with names. Children only see their own work.",
  },
  {
    icon: Lock,
    title: "Secure by design",
    text: "Each family's data is walled off at the database level, and every admin action is logged.",
  },
];

export function SafetySection() {
  return (
    <section id="safety" className="scroll-mt-20 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="Safety and privacy"
          title="Built for children from the start"
          description="Designed around UK GDPR and the Age Appropriate Design Code (the Children's Code)."
        />
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-2xl bg-background p-6 ring-1 ring-slate-900/5">
              <span className="flex size-11 items-center justify-center rounded-xl bg-brand-teal/10 text-[#0f766e]">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-5 font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
