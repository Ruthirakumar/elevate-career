import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingDbObject } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/lib/auth/roles";

/**
 * Admin reads. Profile and learning data are read with the admin's own session
 * (RLS grants admins read access). Sign-in details (email, last sign-in,
 * suspension) live in Supabase Auth and need the service-role client, so every
 * caller must have passed requireRole("admin") first.
 */

type Sb = Awaited<ReturnType<typeof createClient>>;

type Filter = ["eq" | "gte", string, string];

/** Row count, or null when the table doesn't exist yet (migration not applied). */
async function count(sb: Sb, table: string, filters: Filter[] = []): Promise<number | null> {
  let q = sb.from(table).select("*", { count: "exact", head: true });
  for (const [op, col, val] of filters) q = op === "eq" ? q.eq(col, val) : q.gte(col, val);
  const { count: n, error } = await q;
  if (error) {
    if (isMissingDbObject(error)) return null;
    throw new Error(`Couldn't count ${table}: ${error.message}`);
  }
  // A HEAD request on a missing table returns no error and no count.
  return n ?? null;
}

export type PlatformStats = {
  parents: number;
  students: number;
  admins: number;
  newParents7d: number;
  newStudents7d: number;
  questionsPublished: number;
  questionsAwaitingReview: number;
  lessonsPublished: number;
  practiceSessions7d: number | null;
  answers7d: number | null;
  activeStudents7d: number | null;
  mocksSubmitted7d: number | null;
  mocksPublished: number | null;
  tasksSet7d: number | null;
};

export async function getPlatformStats(): Promise<PlatformStats> {
  const sb = await createClient();
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const role = (r: AppRole, recent = false) =>
    count(sb, "profiles", recent ? [["eq", "role", r], ["gte", "created_at", since]] : [["eq", "role", r]]);

  // Distinct active students: read ids from recent answers (bounded).
  const activeStudents = async (): Promise<number | null> => {
    const { data, error } = await sb.from("student_answers").select("student_id").gte("answered_at", since).limit(10000);
    if (error) return isMissingDbObject(error) ? null : Promise.reject(new Error(error.message));
    return new Set((data ?? []).map((r) => r.student_id)).size;
  };

  const [parents, students, admins, newParents7d, newStudents7d, questionsPublished, questionsAwaitingReview, lessonsPublished,
    practiceSessions7d, answers7d, activeStudents7d, mocksSubmitted7d, mocksPublished, tasksSet7d] = await Promise.all([
    role("parent"), role("student"), role("admin"), role("parent", true), role("student", true),
    count(sb, "questions", [["eq", "status", "published"]]),
    count(sb, "questions", [["eq", "status", "pending_review"]]),
    count(sb, "lessons", [["eq", "status", "published"]]),
    count(sb, "quiz_attempts", [["gte", "started_at", since]]),
    count(sb, "student_answers", [["gte", "answered_at", since]]),
    activeStudents(),
    count(sb, "mock_attempts", [["eq", "status", "submitted"], ["gte", "submitted_at", since]]),
    count(sb, "mock_exams", [["eq", "status", "published"]]),
    count(sb, "study_tasks", [["gte", "created_at", since]]),
  ]);

  return {
    parents: parents ?? 0, students: students ?? 0, admins: admins ?? 0,
    newParents7d: newParents7d ?? 0, newStudents7d: newStudents7d ?? 0,
    questionsPublished: questionsPublished ?? 0, questionsAwaitingReview: questionsAwaitingReview ?? 0, lessonsPublished: lessonsPublished ?? 0,
    practiceSessions7d, answers7d, activeStudents7d, mocksSubmitted7d, mocksPublished, tasksSet7d,
  };
}

/* ------------------------------- users ------------------------------- */

export type AuthInfo = { email: string | null; lastSignInAt: string | null; suspended: boolean };

/** Sign-in details for every account, by id. Fine for an MVP-sized platform (pages of 1,000). */
async function authInfoMap(): Promise<Map<string, AuthInfo>> {
  const admin = createAdminClient();
  const m = new Map<string, AuthInfo>();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Couldn't load sign-in details: ${error.message}`);
    for (const u of data.users) {
      const banned = !!u.banned_until && new Date(u.banned_until).getTime() > Date.now();
      // Children sign in with a username; their internal address isn't shown.
      const email = u.email && !u.email.endsWith("@students.elevate.invalid") ? u.email : null;
      m.set(u.id, { email, lastSignInAt: u.last_sign_in_at ?? null, suspended: banned });
    }
    if (data.users.length < 1000) break;
  }
  return m;
}

export type UserRow = {
  id: string;
  role: AppRole;
  displayName: string;
  createdAt: string;
  username: string | null;
  yearGroup: number | null;
  childCount: number;
} & AuthInfo;

export const USERS_PAGE_SIZE = 25;

/** Characters that would change the meaning of a PostgREST filter. */
const clean = (q: string) => q.replace(/[%,()*\\:"'.]/g, " ").trim().slice(0, 60);

export async function listUsers(opts: { q?: string; role?: AppRole | null; page?: number }): Promise<{ rows: UserRow[]; total: number }> {
  const sb = await createClient();
  const auth = await authInfoMap();
  const q = clean(opts.q ?? "");
  const page = Math.max(1, Math.min(opts.page ?? 1, 1000));

  let query = sb
    .from("profiles")
    .select("id, role, display_name, created_at, student_profiles(username, year_group), parent_profiles(parent_students(count))", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * USERS_PAGE_SIZE, page * USERS_PAGE_SIZE - 1);
  if (opts.role) query = query.eq("role", opts.role);
  if (q) {
    const { data: byUsername } = await sb.from("student_profiles").select("id").ilike("username", `%${q}%`).limit(200);
    const lower = q.toLowerCase();
    const byEmail = [...auth.entries()].filter(([, a]) => a.email?.toLowerCase().includes(lower)).map(([id]) => id).slice(0, 200);
    const ids = [...(byUsername ?? []).map((r) => r.id), ...byEmail];
    query = query.or(ids.length ? `display_name.ilike.%${q}%,id.in.(${ids.join(",")})` : `display_name.ilike.%${q}%`);
  }
  type Row = {
    id: string; role: AppRole; display_name: string; created_at: string;
    student_profiles: { username: string; year_group: number } | null;
    parent_profiles: { parent_students: { count: number }[] } | null;
  };
  const { data, error, count: total } = await query.overrideTypes<Row[], { merge: false }>();
  if (error) throw new Error(`Couldn't load users: ${error.message}`);
  return {
    total: total ?? 0,
    rows: (data ?? []).map((r) => ({
      id: r.id,
      role: r.role,
      displayName: r.display_name,
      createdAt: r.created_at,
      username: r.student_profiles?.username ?? null,
      yearGroup: r.student_profiles?.year_group ?? null,
      childCount: r.parent_profiles?.parent_students?.[0]?.count ?? 0,
      ...(auth.get(r.id) ?? { email: null, lastSignInAt: null, suspended: false }),
    })),
  };
}

export type UserDetail = UserRow & {
  targetRegion: string | null;
  children: { id: string; displayName: string; username: string; yearGroup: number }[];
  parents: { id: string; displayName: string }[];
  activity: { practiceSessions: number | null; mocksSubmitted: number | null; tasks: number | null };
};

export async function getUserDetail(id: string): Promise<UserDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const sb = await createClient();
  const { data: p, error } = await sb
    .from("profiles")
    .select("id, role, display_name, created_at, student_profiles(username, year_group, target_region)")
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<{ id: string; role: AppRole; display_name: string; created_at: string; student_profiles: { username: string; year_group: number; target_region: string | null } | null }, { merge: false }>();
  if (error) throw new Error(`Couldn't load the user: ${error.message}`);
  if (!p) return null;

  const { data: authUser } = await createAdminClient().auth.admin.getUserById(id);
  const u = authUser?.user;
  const info: AuthInfo = {
    email: u?.email && !u.email.endsWith("@students.elevate.invalid") ? u.email : null,
    lastSignInAt: u?.last_sign_in_at ?? null,
    suspended: !!u?.banned_until && new Date(u.banned_until).getTime() > Date.now(),
  };

  type Link = { student_profiles?: { id: string; username: string; year_group: number; profiles: { display_name: string } | null } | null; parent_profiles?: { id: string; profiles: { display_name: string } | null } | null };
  let children: UserDetail["children"] = [];
  let parents: UserDetail["parents"] = [];
  if (p.role === "parent") {
    const { data } = await sb.from("parent_students").select("student_profiles(id, username, year_group, profiles(display_name))").eq("parent_id", id);
    children = ((data ?? []) as unknown as Link[]).flatMap((l) => l.student_profiles ? [{
      id: l.student_profiles.id, username: l.student_profiles.username, yearGroup: l.student_profiles.year_group,
      displayName: l.student_profiles.profiles?.display_name ?? l.student_profiles.username,
    }] : []);
  }
  if (p.role === "student") {
    const { data } = await sb.from("parent_students").select("parent_profiles(id, profiles(display_name))").eq("student_id", id);
    parents = ((data ?? []) as unknown as Link[]).flatMap((l) => l.parent_profiles ? [{ id: l.parent_profiles.id, displayName: l.parent_profiles.profiles?.display_name ?? "Parent" }] : []);
  }

  const byStudent: Filter[] = [["eq", "student_id", id]];
  const [practiceSessions, mocksSubmitted, tasks] = p.role === "student"
    ? await Promise.all([count(sb, "quiz_attempts", byStudent), count(sb, "mock_attempts", byStudent), count(sb, "study_tasks", byStudent)])
    : [null, null, null];

  return {
    id: p.id, role: p.role, displayName: p.display_name, createdAt: p.created_at,
    username: p.student_profiles?.username ?? null, yearGroup: p.student_profiles?.year_group ?? null,
    targetRegion: p.student_profiles?.target_region ?? null, childCount: children.length,
    ...info, children, parents, activity: { practiceSessions, mocksSubmitted, tasks },
  };
}

/* ------------------------------ audit log ---------------------------- */

export type AuditRow = { id: number; createdAt: string; action: string; entityType: string; entityId: string | null; actor: string | null; actorId: string | null; details: Record<string, unknown> };
export const AUDIT_PAGE_SIZE = 50;

export async function listAudit(opts: { action?: string; actorId?: string; page?: number }): Promise<{ rows: AuditRow[]; total: number }> {
  const sb = await createClient();
  const page = Math.max(1, Math.min(opts.page ?? 1, 1000));
  let q = sb
    .from("audit_logs")
    .select("id, action, entity_type, entity_id, details, created_at, actor_id, profiles(display_name)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * AUDIT_PAGE_SIZE, page * AUDIT_PAGE_SIZE - 1);
  const action = clean(opts.action ?? "");
  if (action) q = q.ilike("action", `%${action}%`);
  if (opts.actorId && /^[0-9a-f-]{36}$/i.test(opts.actorId)) q = q.eq("actor_id", opts.actorId);
  type Row = { id: number; action: string; entity_type: string; entity_id: string | null; details: Record<string, unknown>; created_at: string; actor_id: string | null; profiles: { display_name: string } | null };
  const { data, error, count: total } = await q.overrideTypes<Row[], { merge: false }>();
  if (error) throw new Error(`Couldn't load the audit log: ${error.message}`);
  return {
    total: total ?? 0,
    rows: (data ?? []).map((r) => ({
      id: r.id, createdAt: r.created_at, action: r.action, entityType: r.entity_type, entityId: r.entity_id,
      actor: r.profiles?.display_name ?? null, actorId: r.actor_id, details: r.details ?? {},
    })),
  };
}
