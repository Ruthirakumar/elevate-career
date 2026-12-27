/** Shared (client-safe) auth constants. Nothing secret lives here. */

export type AppRole = "student" | "parent" | "admin";

export const ROLE_HOME: Record<AppRole, string> = {
  student: "/student",
  parent: "/parent",
  admin: "/admin",
};

export function homeForRole(role: string | null | undefined): string {
  return ROLE_HOME[(role as AppRole) ?? "parent"] ?? "/parent";
}

/**
 * Children sign in with a username. Supabase Auth needs an email, so each child
 * gets a synthetic address on the reserved `.invalid` TLD (RFC 2606): it can
 * never receive mail, and no real child email is ever collected.
 */
export const CHILD_EMAIL_DOMAIN = "students.elevate.invalid";

export function childEmail(username: string): string {
  return `${username.trim().toLowerCase()}@${CHILD_EMAIL_DOMAIN}`;
}

/** Most children a single parent account may hold (abuse guard). */
export const MAX_CHILDREN_PER_PARENT = 6;
