/** Generation job shapes shared by server and client. */

export type JobStatus = "queued" | "running" | "completed" | "failed" | "cancelled";

export type JobView = {
  id: string;
  kind: "questions" | "lessons";
  status: JobStatus;
  subjectName: string;
  topicId: string;
  topicName: string;
  subtopicName: string | null;
  params: Record<string, unknown>;
  requestedCount: number;
  attemptedCount: number;
  producedCount: number;
  validatedCount: number;
  flaggedCount: number;
  skippedCount: number;
  batchesDone: number;
  failedBatches: number;
  estimatedCostUsd: number;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  lastError: string | null;
  leaseUntil: string | null;
  requestedByName: string | null;
  createdAt: string;
  finishedAt: string | null;
};

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  queued: "Queued",
  running: "Running",
  completed: "Completed",
  failed: "Stopped",
  cancelled: "Cancelled",
};

export const JOB_STATUS_BADGE: Record<JobStatus, "outline" | "info" | "success" | "destructive" | "secondary"> = {
  queued: "outline",
  running: "info",
  completed: "success",
  failed: "destructive",
  cancelled: "secondary",
};

export function isActive(status: JobStatus) {
  return status === "queued" || status === "running";
}

export function formatUsd(n: number) {
  return n < 1 && n > 0 ? `$${n.toFixed(3)}` : `$${n.toFixed(2)}`;
}

/**
 * Rough token use per item, including Claude's thinking at medium effort.
 * Only for the estimate shown before a job starts; real costs are logged.
 */
const TYPICAL = {
  question: { input: 300, output: 800 },
  crossCheck: { input: 250, output: 350 },
  lesson: { input: 1500, output: 7000 },
  batchOverhead: { input: 1500, output: 0 },
} as const;

export function estimateCost(
  kind: "questions" | "lessons",
  count: number,
  settings: { prices: { input: number; output: number }; crossCheckEnabled: boolean },
): number {
  const p = settings.prices;
  const price = (t: { input: number; output: number }) => (t.input * p.input + t.output * p.output) / 1_000_000;
  if (kind === "lessons") return count * (price(TYPICAL.lesson) + price(TYPICAL.batchOverhead));
  const batches = Math.ceil(count / 10);
  const perQuestion = price(TYPICAL.question) + (settings.crossCheckEnabled ? price(TYPICAL.crossCheck) : 0);
  return count * perQuestion + batches * price(TYPICAL.batchOverhead) * (settings.crossCheckEnabled ? 2 : 1);
}

