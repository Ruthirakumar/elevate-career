import "server-only";
import { z } from "zod";

/**
 * Server-only secrets. Importing this file from a Client Component fails the
 * build (via `server-only`), so these values can never be bundled for the browser.
 * Each getter validates lazily, so a missing secret only breaks the feature that needs it.
 */

function required(name: string, schema: z.ZodString = z.string().min(20)): string {
  const parsed = schema.safeParse(process.env[name]);
  if (!parsed.success) {
    throw new Error(`${name} is missing or invalid. Add it to .env.local (see docs/ENVIRONMENT.md).`);
  }
  return parsed.data;
}

export const serverEnv = {
  anthropicApiKey: () => required("ANTHROPIC_API_KEY", z.string().startsWith("sk-ant-")),
  supabaseServiceRoleKey: () => required("SUPABASE_SERVICE_ROLE_KEY"),
};
