import { ChevronDown } from "lucide-react";
import { SectionHeading } from "./section-heading";

const FAQS = [
  {
    q: "Which 11+ exams does Elevate prepare for?",
    a: "Elevate covers the four areas most 11+ tests draw on: Maths, English, Verbal Reasoning and Non-Verbal Reasoning. Formats differ between schools and regions, so check which subjects your target schools test and focus your child's plan on those.",
  },
  {
    q: "What age is it for?",
    a: "Elevate is designed for children in Years 4 to 6 (roughly ages 8 to 11). Most families start in Year 4 or Year 5.",
  },
  {
    q: "How are the questions created?",
    a: "Questions are drafted with the help of AI, then pass automatic checks for correctness and duplicates. A member of our team reviews and approves every question before any child can see it.",
  },
  {
    q: "Does my child need their own email address?",
    a: "No. You create your child's account from your parent dashboard and choose a username and password for them.",
  },
  {
    q: "What information do you keep about my child?",
    a: "Only what's needed to run their learning: a first name or nickname, year group, target region, and their answers and progress. There are no public profiles and no messaging.",
  },
  {
    q: "Can I follow more than one child?",
    a: "Yes. One parent account can hold several children, each with their own login, plan and progress.",
  },
];

export function FaqSection() {
  return (
    <section id="faq" className="scroll-mt-20 py-20 sm:py-24">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <SectionHeading eyebrow="FAQ" title="Questions parents ask" />
        <div className="mt-10 space-y-3">
          {FAQS.map(({ q, a }) => (
            <details
              key={q}
              className="group rounded-2xl bg-white px-5 shadow-card ring-1 ring-slate-900/5 open:shadow-card-hover"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
                {q}
                <ChevronDown
                  className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <p className="pb-5 text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
