# Environment variables

Copy `.env.example` to `.env.local` and fill in the values. `.env.local` is git-ignored.
Restart `npm run dev` after any change. In production, set the same variables in **Vercel → Project → Settings → Environment Variables**.

| Variable | Exposed to browser? | Where to find it | Used by |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes (safe) | Supabase → Project Settings → Data API → Project URL | All Supabase clients |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes (safe; RLS protects data) | Supabase → Project Settings → API Keys → **Publishable key** (`sb_publishable_…`) | Browser + server clients acting as the signed-in user |
| `SUPABASE_SERVICE_ROLE_KEY` | **Never** | Supabase → Project Settings → API Keys → **Secret key** (`sb_secret_…`) or legacy `service_role` | `src/lib/supabase/admin.ts` only (bypasses RLS) |
| `ANTHROPIC_API_KEY` | **Never** | https://platform.claude.com/settings/keys | `src/services/ai/*` only |
| `AI_PROVIDER` | No | Leave unset. `fake` makes the app return made-up questions instead of calling Claude | Automated tests only |
| `ELEVATE_ALLOW_FAKE_AI` | No | Must be `1` for `AI_PROVIDER=fake` to work, so the fake can't be switched on by accident | Automated tests only |
| `SITE_URL` | No | Your public address, e.g. `https://elevate.example.com` (no trailing slash). Recommended in production | Links in sign-up confirmation emails |
| `ELEVATE_SHOW_DESIGN_SYSTEM` | No | Leave unset. `1` shows the `/design-system` showcase in production | Development only |

## Rules

- **Never set `AI_PROVIDER` or `ELEVATE_ALLOW_FAKE_AI` in Vercel.** They exist so tests can run the
  whole generation flow without spending money.

- Secrets are read only through `src/lib/env.server.ts`, which imports `server-only`; importing it from a Client Component fails the build.
- Never prefix a secret with `NEXT_PUBLIC_` — Next.js inlines those into browser JavaScript.
- Missing variables raise a clear error naming the variable, only in the feature that needs it.
- Rotate a key immediately if it is ever committed, pasted into a chat or logged.
