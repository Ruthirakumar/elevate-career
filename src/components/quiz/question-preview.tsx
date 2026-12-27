import { Check } from "lucide-react";
import { cn } from "cn";
import { Markdown } from "@/components/learning/markdown";
import { OPTION_TYPES, type QuestionDraft } from "@/services/questions/types";

/**
 * Renders an SVG diagram as an image. Browsers never run scripts or fetch
 * external resources from an SVG loaded through <img>, so admin- or
 * AI-supplied SVG is safe to show this way (never inline it into the DOM).
 */
export function QuestionDiagram({ svg, label }: { svg: string; label: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- data URI; next/image adds nothing here
    <img
      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
      alt={label}
      className="mx-auto max-h-72 w-auto max-w-full rounded-xl bg-white p-2 ring-1 ring-slate-900/5"
    />
  );
}

const LETTERS = "ABCDEF";

/** Admin preview: shows the question as a student will see it, with the answer marked. */
export function QuestionPreview({
  question,
  showAnswer = true,
}: {
  question: Pick<QuestionDraft, "type" | "stem" | "diagramSvg" | "options" | "acceptedAnswers" | "explanation" | "marks">;
  showAnswer?: boolean;
}) {
  const usesOptions = OPTION_TYPES.has(question.type);
  const answers = question.acceptedAnswers.map((a) => a.trim()).filter(Boolean);

  return (
    <div className="space-y-5">
      <div className="[&_div]:text-base">
        {question.stem.trim() ? <Markdown>{question.stem}</Markdown> : <p className="text-muted-foreground">The question will appear here.</p>}
      </div>

      {question.type === "visual" && question.diagramSvg?.trim() && (
        <QuestionDiagram svg={question.diagramSvg} label="Diagram for this question" />
      )}

      {usesOptions ? (
        <ol className={cn("grid gap-2", question.type === "true_false" ? "grid-cols-2" : "sm:grid-cols-2")}>
          {question.options.map((o, i) => (
            <li
              key={i}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ring-1",
                showAnswer && o.isCorrect ? "bg-success/10 ring-success/40" : "bg-white ring-slate-900/10",
              )}
            >
              <span
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-lg text-xs font-bold",
                  showAnswer && o.isCorrect ? "bg-success text-white" : "bg-muted text-muted-foreground",
                )}
                aria-hidden
              >
                {LETTERS[i]}
              </span>
              <span className="min-w-0 flex-1 break-words">{o.body || <span className="text-muted-foreground">Empty option</span>}</span>
              {showAnswer && o.isCorrect && (
                <>
                  <Check className="size-4 text-success" aria-hidden />
                  <span className="sr-only">(correct answer)</span>
                </>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 text-sm text-muted-foreground">
          {question.type === "numerical" ? "Student types a number" : question.type === "sequence" ? "Student types the sequence" : "Student types an answer"}
          {showAnswer && answers.length > 0 && (
            <p className="mt-1 text-foreground">
              Accepted: <span className="font-medium">{answers.join(" · ")}</span>
            </p>
          )}
        </div>
      )}

      {showAnswer && question.explanation.trim() && (
        <div className="rounded-xl bg-brand-teal/5 p-4 ring-1 ring-brand-teal/20">
          <p className="mb-1 text-xs font-semibold tracking-wide text-[#0f766e] uppercase">Explanation</p>
          <div className="[&_div]:text-sm [&_p]:my-1.5">
            <Markdown>{question.explanation}</Markdown>
          </div>
        </div>
      )}
    </div>
  );
}
