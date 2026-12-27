"use client";

import { useActionState, useState } from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import type { FormState } from "@/lib/validations/auth";
import type { Subtopic } from "@/services/curriculum";
import { generateLessonDrafts } from "./actions";

const SELECT_CLS =
  "h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function GenerateLessonsDialog({
  topicId,
  topicName,
  subtopics,
}: {
  topicId: string;
  topicName: string;
  subtopics: Subtopic[];
}) {
  const [open, setOpen] = useState(false);
  // Controlled, so a failed attempt keeps what the admin chose.
  const [values, setValues] = useState({ subtopicId: "", level: "foundation", count: "1", notes: "" });
  const set = (key: keyof typeof values) => (e: React.ChangeEvent<HTMLSelectElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));

  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await generateLessonDrafts(prev, formData);
    if (result.ok) {
      toast.success(result.message);
      setOpen(false);
    }
    return result;
  }, {});

  return (
    // Stay open while Claude writes, so the result or error is always seen.
    <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Sparkles aria-hidden /> Generate with Claude
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Generate {topicName} lessons</DialogTitle>
          <DialogDescription>
            Claude writes the lessons and saves them as drafts. Check them, then publish. Each run uses paid API credit.
          </DialogDescription>
        </DialogHeader>
        <form action={action} className="space-y-4">
          <input type="hidden" name="topicId" value={topicId} />
          {state.message && !state.ok && !pending && <FormMessage>{state.message}</FormMessage>}
          <div className="space-y-1.5">
            <Label htmlFor="gen-subtopic">Subtopic</Label>
            <select id="gen-subtopic" name="subtopicId" value={values.subtopicId} onChange={set("subtopicId")} className={SELECT_CLS}>
              <option value="">Whole topic</option>
              {subtopics.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="gen-level">Level</Label>
              <select id="gen-level" name="level" value={values.level} onChange={set("level")} className={SELECT_CLS}>
                <option value="foundation">Foundation</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gen-count">Number of lessons</Label>
              <select id="gen-count" name="count" value={values.count} onChange={set("count")} className={SELECT_CLS}>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="gen-notes">Extra instructions (optional)</Label>
            <Textarea
              id="gen-notes"
              name="notes"
              value={values.notes}
              onChange={set("notes")}
              rows={3}
              maxLength={1000}
              placeholder="For example: focus on adding fractions with different denominators"
            />
          </div>
          {pending && (
            <p role="status" className="text-sm text-muted-foreground">
              Claude is writing. This can take a few minutes, so keep this page open.
            </p>
          )}
          <DialogFooter>
            <SubmitButton pendingText="Writing…">
              <Sparkles aria-hidden /> Generate drafts
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
