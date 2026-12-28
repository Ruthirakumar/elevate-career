"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { writeAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import type { FormState } from "@/lib/validations/auth";

/**
 * Account administration. Uses the service-role client (Supabase Auth admin
 * API), so every action checks the caller is an admin first, refuses to act
 * on admin accounts (including their own), and writes an audit entry.
 */

const idSchema = z.uuid();

async function target(userId: unknown) {
  const admin = await requireRole("admin");
  const id = idSchema.safeParse(userId);
  if (!id.success) return { admin, error: "Couldn't read that request." } as const;
  const sb = createAdminClient();
  const { data: profile } = await sb.from("profiles").select("id, role, display_name").eq("id", id.data).maybeSingle();
  if (!profile) return { admin, error: "That account no longer exists." } as const;
  if (profile.role === "admin" || profile.id === admin.id) {
    return { admin, error: "Admin accounts can't be changed here. Use the Supabase dashboard." } as const;
  }
  return { admin, sb, profile } as const;
}

// Long enough to mean "until reactivated".
const SUSPEND = "876000h";

export async function setSuspendedAction(userId: string, suspend: boolean): Promise<{ ok: boolean; message: string }> {
  const t = await target(userId);
  if ("error" in t) return { ok: false, message: t.error! };
  const { error } = await t.sb.auth.admin.updateUserById(t.profile.id, { ban_duration: suspend ? SUSPEND : "none" });
  if (error) {
    console.error("[admin.users]", error.code, error.message);
    return { ok: false, message: "Couldn't update the account. Please try again." };
  }
  await writeAudit({
    actorId: t.admin.id,
    action: suspend ? "user.suspend" : "user.reactivate",
    entityType: "profile",
    entityId: t.profile.id,
    details: { role: t.profile.role },
  });
  revalidatePath("/admin/users", "layout");
  return {
    ok: true,
    message: suspend
      ? `${t.profile.display_name} is suspended. They can't sign in again, and any open session ends within an hour.`
      : `${t.profile.display_name} can sign in again.`,
  };
}

/**
 * Permanently deletes an account and all its learning data (UK GDPR erasure).
 * Deleting a parent also deletes children who have no other parent linked.
 * The admin must type the account's display name to confirm.
 */
export async function deleteAccountAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = await target(formData.get("userId"));
  if ("error" in t) return { message: t.error };
  const confirm = String(formData.get("confirm") ?? "").trim();
  if (confirm !== t.profile.display_name) {
    return { message: "Type the name exactly as shown to confirm.", fieldErrors: { confirm: ["The name doesn't match."] } };
  }

  // Work out which children go too (those with no other parent) before deleting anything.
  const onlyChildren: string[] = [];
  if (t.profile.role === "parent") {
    const { data: links, error: lErr } = await t.sb.from("parent_students").select("student_id").eq("parent_id", t.profile.id);
    if (lErr) return { message: "Couldn't check the linked children. Nothing was deleted." };
    for (const { student_id } of links ?? []) {
      const { count } = await t.sb.from("parent_students").select("parent_id", { count: "exact", head: true }).eq("student_id", student_id);
      if (count == null) return { message: "Couldn't check the children's other parents. Nothing was deleted." };
      if (count <= 1) onlyChildren.push(student_id);
    }
  }
  const removed: string[] = [];
  for (const id of onlyChildren) {
    const { error } = await t.sb.auth.admin.deleteUser(id);
    if (error) {
      console.error("[admin.users] child delete", error.code, error.message);
      return { message: `Deleted ${removed.length} of ${onlyChildren.length} child accounts, then hit an error. Please try again.` };
    }
    removed.push(id);
    await writeAudit({ actorId: t.admin.id, action: "user.delete", entityType: "profile", entityId: id, details: { role: "student", withParent: t.profile.id } });
  }
  const { error } = await t.sb.auth.admin.deleteUser(t.profile.id);
  if (error) {
    console.error("[admin.users] delete", error.code, error.message);
    return { message: "Couldn't delete the account. Please try again." };
  }
  await writeAudit({
    actorId: t.admin.id,
    action: "user.delete",
    entityType: "profile",
    entityId: t.profile.id,
    details: { role: t.profile.role, childrenDeleted: removed.length },
  });
  revalidatePath("/admin", "layout");
  redirect("/admin/users?deleted=1");
}
