"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { plannerError } from "@/services/study-planner";

const input = z.object({ taskId: z.uuid(), done: z.boolean() });

/** A student ticks a study task off (or undoes it). The database only lets them change that. */
export async function setTaskDoneAction(taskId: string, done: boolean): Promise<{ ok: boolean; message?: string }> {
  await requireRole("student");
  const parsed = input.safeParse({ taskId, done });
  if (!parsed.success) return { ok: false, message: "Couldn't read that request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_study_task_done", { p_task: parsed.data.taskId, p_done: parsed.data.done });
  if (error) return { ok: false, message: plannerError(error) };
  refresh();
  return { ok: true };
}
