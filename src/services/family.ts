import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Child = {
  id: string;
  displayName: string;
  username: string;
  yearGroup: number;
  targetRegion: string | null;
  createdAt: string;
};

type ChildRow = {
  id: string;
  username: string;
  year_group: number;
  target_region: string | null;
  created_at: string;
  profiles: { display_name: string } | null;
};

/**
 * Children linked to the signed-in parent. Uses the user's own session, so Row
 * Level Security guarantees only their children come back.
 */
export async function listMyChildren(parentId: string): Promise<Child[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("parent_students")
    .select("student_profiles(id, username, year_group, target_region, created_at, profiles(display_name))")
    .eq("parent_id", parentId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Could not load children: ${error.message}`);

  return (data ?? [])
    .map((row) => row.student_profiles as unknown as ChildRow | null)
    .filter((c): c is ChildRow => !!c)
    .map((c) => ({
      id: c.id,
      displayName: c.profiles?.display_name ?? c.username,
      username: c.username,
      yearGroup: c.year_group,
      targetRegion: c.target_region,
      createdAt: c.created_at,
    }));
}

/** One of the signed-in parent's children, or null (not theirs / not found). */
export async function getMyChild(parentId: string, childId: string): Promise<Child | null> {
  if (!/^[0-9a-f-]{36}$/i.test(childId)) return null;
  return (await listMyChildren(parentId)).find((c) => c.id === childId) ?? null;
}
