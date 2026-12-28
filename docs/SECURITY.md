# Security and privacy

Elevate is used by children, so it collects as little as possible and checks access in more than one place. This page describes what's in place and what's still to do.

## Access control

| Layer | What it does |
|---|---|
| `src/proxy.ts` | Refreshes the session and sends signed-out users away from app areas. This is a convenience, not the security boundary. |
| `requireRole()` | Every layout, page and server action checks the role, read from the database, never from the browser. |
| Row Level Security | Every table has RLS on. Students read their own rows, parents read their children's rows (`is_parent_of`), and admins read everything. Learning data is written only through `security definer` database functions that check the caller. |
| Service-role key | Used only in `src/lib/supabase/admin.ts` (`server-only`), and only after a role check, for account administration, AI jobs, audit writes and rate limits. |

**Roles:**
- Roles live in `auth.users.app_metadata`, which only the server can set.
- New sign-ups are always parents.
- Child accounts are created by the server for a parent.
- Admins are promoted by hand (see DATABASE.md).

## Children's data (UK GDPR and the Children's Code)

**What a child's account holds:**
- A display name, a username, a school year and an optional region.
- No email, surname, date of birth or school.
- A child's internal sign-in address uses the reserved `.invalid` domain, so it can never receive mail.

**What the platform does not have:**
- Public profiles.
- Messaging between users.
- Leaderboards.
- Third-party analytics or ads.

**Parents' controls:**
- **Account → Download** gives a full export of the family's data as JSON (right of access).
- **Account → Delete** erases the parent and their children with all learning data (right to erasure).
- Parents can also delete a single child from **Children**.

**Admins:** an admin can suspend or delete parent and student accounts. Every such action is audit-logged. Admin accounts can't be changed from the app.

## Abuse protection

- **Rate limits** (migration 0009):
  - Failed log-ins: 10 per account and 50 per visitor in 15 minutes.
  - Sign-ups: 5 per visitor an hour.
  - Child accounts: 20 per parent a day.
  - Practice sessions: 60 an hour.
  - Mock sittings: 20 a day.
  - Planner tasks: 100 an hour per child.
  - Supabase Auth applies its own limits too.
- **AI cost:** Claude is called only by admins, from the server, within a monthly budget and a per-job item cap. Students and parents never trigger AI calls.
- **Input validation:** zod on every form and server action, plus check constraints in the database.
- **Login errors** don't reveal whether an account exists.

## Content safety

- **Review before publishing:** questions and lessons reach students only once an admin has published them. AI output is validated automatically and then reviewed by a person. Nothing is published automatically.
- **Markdown:** rendered without raw HTML.
- **Question diagrams:** SVG diagrams are shown only through `<img>` data URIs, where browsers never run scripts.
- **No raw HTML injection:** there is no `dangerouslySetInnerHTML` in the app.

## HTTP headers

Set in `next.config.ts` for every response:
- `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS and `Cross-Origin-Opener-Policy`.
- A Content Security Policy limited to `frame-ancestors`, `base-uri`, `form-action` and `object-src`.

A full script-restricting CSP would need per-request nonces, which conflicts with partial prerendering. It's a candidate for later.

## Audit log

Security-relevant actions are written to `audit_logs`. Browsers can't write to it. Admins read it at **Admin → Overview → Full audit log**. Recorded actions include:
- sign-ups and child creation and removal
- password resets
- question status changes
- AI jobs and settings
- mock publishing
- planner changes
- learning-rule changes
- account suspension, deletion and data export

## Secrets

See ENVIRONMENT.md. In short: never prefix a secret with `NEXT_PUBLIC_`, and never set the test-only AI variables in production. Rotate any key that leaks.

## Known gaps

- **Suspension delay:** suspending an account blocks new sign-ins at once, but a session already open stays valid until its access token expires (up to an hour). To end it immediately, delete the account.
- **Billing:** not connected (see Admin → Subscriptions).
- **Privacy notice:** needs writing, along with a review against the ICO Children's Code standards, before launch.
- **Data retention:** no retention period is enforced yet. Decide one, for example removing accounts inactive for two years, and schedule it.
