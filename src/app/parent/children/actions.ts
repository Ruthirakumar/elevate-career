"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { childEmail, MAX_CHILDREN_PER_PARENT } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAudit } from "@/lib/audit";
import {
  createChildSchema,
  fieldErrorsOf,
  resetChildPasswordSchema,
  type FormState,
} from "@/lib/validations/auth";
import { z } from "zod";
import { checkLimits, LIMITS, limitKey } from "@/lib/rate-limit";

/** True only if `childId` is linked to `parentId`. Checked server-side before any change. */
async function ownsChild(parentId: string, childId: string) {
  const { count } = await createAdminClient()
    .from("parent_students")
    .select("student_id", { count: "exact", head: true })
    .eq("parent_id", parentId)
    .eq("student_id", childId);
  return count === 1;
}

export async function createChild(_prev: FormState, formData: FormData): Promise<FormState> {
  const parent = await requireRole("parent");
  const raw = Object.fromEntries(formData) as Record<string, string>;
  const values = { displayName: raw.displayName, username: raw.username, yearGroup: raw.yearGroup, targetRegion: raw.targetRegion };

  const parsed = createChildSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  const child = parsed.data;

  if (!(await checkLimits([{ key: limitKey("child:create", parent.id), ...LIMITS.childCreate }], true))) {
    return { message: "You've added a lot of accounts today. Please try again tomorrow.", values };
  }

  const admin = createAdminClient();
  const { count } = await admin
    .from("parent_students")
    .select("student_id", { count: "exact", head: true })
    .eq("parent_id", parent.id);
  if ((count ?? 0) >= MAX_CHILDREN_PER_PARENT) {
    return { message: `You can add up to ${MAX_CHILDREN_PER_PARENT} children.`, values };
  }

  // The database trigger creates student_profiles + the parent link atomically.
  const { data, error } = await admin.auth.admin.createUser({
    email: childEmail(child.username),
    password: child.password,
    email_confirm: true,
    app_metadata: {
      role: "student",
      display_name: child.displayName,
      username: child.username,
      year_group: child.yearGroup,
      target_region: child.targetRegion,
      parent_id: parent.id,
    },
  });

  if (error || !data.user) {
    if (error?.code === "email_exists" || /already (been )?registered/i.test(error?.message ?? "")) {
      return { fieldErrors: { username: ["That username is taken. Try another."] }, values };
    }
    if (error?.code === "weak_password") {
      return { fieldErrors: { password: ["Choose a stronger password."] }, values };
    }
    console.error("[createChild]", error?.code, error?.message);
    return { message: "We couldn't create that account. Please try again.", values };
  }

  // Defence in depth: the account must now be a student linked to this parent.
  // If the database triggers didn't run (e.g. a migration is missing), undo it
  // rather than leave a login with the wrong role.
  if (!(await ownsChild(parent.id, data.user.id))) {
    await admin.auth.admin.deleteUser(data.user.id);
    console.error("[createChild] student profile/link missing after createUser; is migration 0002 applied?");
    return { message: "We couldn't finish setting up that account. Please try again later.", values };
  }

  await writeAudit({
    actorId: parent.id,
    action: "student.create",
    entityType: "student_profile",
    entityId: data.user.id,
    details: { username: child.username, year_group: child.yearGroup },
  });

  revalidatePath("/parent", "layout");
  return { ok: true, message: `${child.displayName}'s account is ready. Username: ${child.username}` };
}

export async function resetChildPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parent = await requireRole("parent");
  const parsed = resetChildPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  const { childId, password } = parsed.data;
  if (!(await ownsChild(parent.id, childId))) return { message: "Child not found." };

  const { error } = await createAdminClient().auth.admin.updateUserById(childId, { password });
  if (error) {
    if (error.code === "weak_password") return { fieldErrors: { password: ["Choose a stronger password."] } };
    console.error("[resetChildPassword]", error.code, error.message);
    return { message: "We couldn't reset the password. Please try again." };
  }

  await writeAudit({ actorId: parent.id, action: "student.password_reset", entityType: "student_profile", entityId: childId });
  return { ok: true, message: "Password updated." };
}

export async function removeChild(_prev: FormState, formData: FormData): Promise<FormState> {
  const parent = await requireRole("parent");
  const parsed = z.object({ childId: z.uuid() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: "Child not found." };

  const { childId } = parsed.data;
  if (!(await ownsChild(parent.id, childId))) return { message: "Child not found." };

  // Deleting the auth user cascades to profile, student profile, links and (later) all learning data.
  const { error } = await createAdminClient().auth.admin.deleteUser(childId);
  if (error) {
    console.error("[removeChild]", error.code, error.message);
    return { message: "We couldn't remove that account. Please try again." };
  }

  await writeAudit({ actorId: parent.id, action: "student.delete", entityType: "student_profile", entityId: childId });
  revalidatePath("/parent", "layout");
  return { ok: true };
}
