import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { StudentOverview } from "@/types/dashboard";

/**
 * Progress data for one student, from `student_overview()` (migration 0008).
 * The database function checks the caller is the student, their parent or an
 * admin, so this is safe to call with any id; callers still check ownership
 * first so they can show a proper "not found".
 *
 * Returns null when migration 0008 hasn't been applied yet, so pages can say
 * so instead of failing.
 */
export async function getStudentOverview(studentId: string): Promise<StudentOverview | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("student_overview", { p_student: studentId });
  if (error) {
    // PGRST202: function not found (migration 0008 not applied yet).
    if (error.code === "PGRST202" || error.code === "42883") return null;
    throw new Error(`Couldn't load progress: ${error.message}`);
  }
  return data as StudentOverview;
}
