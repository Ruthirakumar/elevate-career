import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Records a security-relevant action. Failures are logged, not thrown: an audit
 * hiccup must not undo an action that already succeeded.
 */
export async function writeAudit(entry: {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
}) {
  const { error } = await createAdminClient()
    .from("audit_logs")
    .insert({
      actor_id: entry.actorId,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      details: entry.details ?? {},
    });
  if (error) console.error("[audit] failed to write", entry.action, error.message);
}
