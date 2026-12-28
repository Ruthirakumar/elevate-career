/**
 * True when a query failed because a table or function doesn't exist yet,
 * i.e. its migration hasn't been applied. Pages then say the feature isn't
 * switched on instead of crashing.
 */
export function isMissingDbObject(e: { code?: string } | null | undefined): boolean {
  return !!e && ["PGRST205", "PGRST202", "42P01", "42883"].includes(e.code ?? "");
}
