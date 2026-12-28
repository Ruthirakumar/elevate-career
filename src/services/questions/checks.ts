import { OPTION_TYPES, type QuestionDraft } from "./types";

/**
 * Deterministic question checks (spec §5B), run in the editor as you type and
 * again on the server. Phase 7 runs the same checks on Claude's output before
 * anything reaches the review queue.
 *
 *  - `blocking`: the question can be saved as a draft but cannot be approved
 *    or published. The database enforces the same rules (question_problems()).
 *  - `warnings`: likely problems a reviewer should look at; never blocking.
 */

export type CheckIssue = { field: string; message: string };
export type CheckResult = { blocking: CheckIssue[]; warnings: CheckIssue[] };

const NUMBER = /^-?\d+(\.\d+)?$/;

export function normalise(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

export function checkQuestion(q: QuestionDraft): CheckResult {
  const blocking: CheckIssue[] = [];
  const warnings: CheckIssue[] = [];
  const explanation = normalise(q.explanation);

  if (q.explanation.trim().length < 10) {
    blocking.push({ field: "explanation", message: "Add an explanation of at least 10 characters." });
  }

  if (OPTION_TYPES.has(q.type)) {
    const options = q.options.map((o) => ({ ...o, norm: normalise(o.body) }));
    const correct = options.filter((o) => o.isCorrect);

    if (options.length < 2 || options.length > 6) {
      blocking.push({ field: "options", message: "Give between 2 and 6 options." });
    }
    if (options.some((o) => o.norm === "")) {
      blocking.push({ field: "options", message: "Fill in or remove the blank option." });
    }
    if (correct.length !== 1) {
      blocking.push({ field: "options", message: "Mark exactly one option as correct." });
    }
    const seen = new Set<string>();
    for (const o of options) {
      if (o.norm && seen.has(o.norm)) {
        blocking.push({ field: "options", message: `"${o.body.trim()}" appears more than once.` });
        break;
      }
      seen.add(o.norm);
    }
    if (q.type === "true_false") {
      const bodies = options.map((o) => o.norm).sort().join(",");
      if (bodies !== "false,true") {
        blocking.push({ field: "options", message: "True or false questions use exactly the options True and False." });
      }
    }
    if (q.type === "visual" && !q.diagramSvg?.trim()) {
      blocking.push({ field: "diagramSvg", message: "Visual questions need a diagram." });
    }

    // Warnings: things reviewers commonly catch.
    const answer = correct.length === 1 ? correct[0] : undefined;
    if (answer && explanation.length >= 10 && q.type !== "true_false" && !explanation.includes(answer.norm)) {
      warnings.push({
        field: "explanation",
        message: `The explanation never mentions the correct answer ("${answer.body.trim()}"). Check they agree.`,
      });
    }
    if (options.some((o) => /\b(all|none) of the above\b/.test(o.norm))) {
      warnings.push({ field: "options", message: "\"All/None of the above\" options are often ambiguous." });
    }
    if (answer && options.length >= 3) {
      const others = options.filter((o) => o !== answer).map((o) => o.norm.length);
      const longestOther = Math.max(...others);
      if (answer.norm.length > 12 && answer.norm.length > longestOther * 1.8) {
        warnings.push({ field: "options", message: "The correct option is much longer than the rest, which can give it away." });
      }
    }
  } else {
    const answers = q.acceptedAnswers.map((a) => a.trim()).filter(Boolean);
    if (q.options.length > 0) {
      blocking.push({ field: "options", message: "This question type uses typed answers, not options." });
    }
    if (answers.length === 0) {
      blocking.push({ field: "acceptedAnswers", message: "Add the correct answer." });
    }
    if (q.type === "numerical" && answers.some((a) => !NUMBER.test(a))) {
      blocking.push({ field: "acceptedAnswers", message: "Numerical answers must be numbers, like 12 or 0.75." });
    }
    if (answers.length && explanation.length >= 10 && !explanation.includes(normalise(answers[0]))) {
      warnings.push({
        field: "explanation",
        message: `The explanation never mentions the answer ("${answers[0]}"). Check they agree.`,
      });
    }
  }

  if (/\b(not|except|never)\b/i.test(q.stem) && !/\b(NOT|EXCEPT|NEVER)\b/.test(q.stem)) {
    warnings.push({ field: "stem", message: "The question contains a negative (not/except). Consider writing it in capitals so it isn't missed." });
  }
  if (q.marks > 1 && q.estimatedSeconds < 30) {
    warnings.push({ field: "estimatedSeconds", message: "The time looks short for a question worth more than one mark." });
  }

  return { blocking, warnings };
}

const LETTERS = "ABCDEF";

/**
 * Does an independent solver's answer match the question's key?
 * Options: the letter of the correct option. Typed: equal numbers for
 * numerical questions, otherwise the same text as any accepted answer.
 */
export function answerAgrees(q: QuestionDraft, answer: string): boolean {
  const given = normalise(answer).replace(/[.!]$/, "");
  if (OPTION_TYPES.has(q.type)) {
    const correct = q.options.findIndex((o) => o.isCorrect);
    if (correct < 0) return false;
    const letter = given.match(/^\(?([a-f])\)?(?:[.)]|$|\s)/)?.[1];
    if (letter) return LETTERS.indexOf(letter.toUpperCase()) === correct;
    return given === normalise(q.options[correct].body); // solver wrote the option text instead
  }
  const accepted = q.acceptedAnswers.map((a) => normalise(a));
  if (q.type === "numerical") {
    const n = Number(given.replace(/,/g, ""));
    return Number.isFinite(n) && accepted.some((a) => Number(a) === n);
  }
  const loose = (t: string) => t.replace(/\s*,\s*/g, ",").replace(/["']/g, "");
  return accepted.some((a) => loose(a) === loose(given));
}
