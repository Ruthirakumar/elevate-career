"use server";

import { redirect } from "next/navigation";
import { writeAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/validations/auth";

/**
 * A parent deletes their own account (UK GDPR erasure). Children linked only
 * to them are deleted too, with all their learning data.
 */
export async function deleteMyAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const parent = await requireRole("parent");
  if (String(formData.get("confirm") ?? "").trim() !== "DELETE") {
    return { message: "Type DELETE in capitals to confirm.", fieldErrors: { confirm: ["Type DELETE to confirm."] } };
  }
  const admin = createAdminClient();
  const { data: links, error: lErr } = await admin.from("parent_students").select("student_id").eq("parent_id", parent.id);
  if (lErr) return { message: "Something went wrong. Nothing was deleted. Please try again." };
  const only: string[] = [];
  for (const { student_id } of links ?? []) {
    const { count } = await admin.from("parent_students").select("parent_id", { count: "exact", head: true }).eq("student_id", student_id);
    if (count == null) return { message: "Something went wrong. Nothing was deleted. Please try again." };
    if (count <= 1) only.push(student_id);
  }
  for (const id of only) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) {
      console.error("[account.delete] child", error.code, error.message);
      return { message: "We couldn't delete a child's account. Please try again or contact us." };
    }
  }
  // Recorded before the account goes, so the entry names the actor id in details.
  await writeAudit({ actorId: parent.id, action: "account.delete_self", entityType: "profile", entityId: parent.id, details: { childrenDeleted: only.length } });
  const { error } = await admin.auth.admin.deleteUser(parent.id);
  if (error) {
    console.error("[account.delete]", error.code, error.message);
    return { message: "We couldn't delete your account. Please try again or contact us." };
  }
  const supabase = await createClient();
  await supabase.auth.signOut().catch(() => {});
  redirect("/?account=deleted");
}
