# Deploying Elevate

The stack is Next.js on Vercel, with Supabase for the database and auth. Follow these steps in order.

## 1. Database

In Supabase → SQL Editor, run each file in `supabase/migrations/` that isn't applied yet, in number order. After each one, run the matching `supabase/checks/000N_verify.sql`. Every row must show `ok = true`.

| Migration | Phase |
|---|---|
| 0001–0005 | Accounts, curriculum, question bank, AI generation |
| 0006 | Practice |
| 0007 | Mock exams |
| 0008 | Planner and analytics |
| 0009 | Rate limits |

Until a migration is applied, the pages that need it show a "not switched on yet" notice. They don't fail.

## 2. Supabase settings

- **Authentication → URL Configuration:**
  - Set **Site URL** to your production address.
  - Add `https://<your-domain>/auth/callback` (and your preview domains, if you use them) to **Redirect URLs**.
- **Authentication → Email:**
  - Keep **Confirm email** on for parents.
  - Use a custom SMTP sender before launch. Supabase's built-in sender is heavily rate-limited.
- **Authentication → Attack protection:**
  - Turn on leaked-password protection, if your plan has it.
  - Consider CAPTCHA on sign-up.
- **Admins:** make yourself an admin (see DATABASE.md).

## 3. Vercel

1. Import the repository and pick the branch to deploy.
2. In **Settings → Environment Variables**, add the variables listed in ENVIRONMENT.md for Production (and Preview if you use it):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`: mark it **Sensitive**.
   - `ANTHROPIC_API_KEY`: mark it **Sensitive**.
   - `SITE_URL`: your production address.

   Do **not** set `AI_PROVIDER`, `ELEVATE_ALLOW_FAKE_AI` or `ELEVATE_SHOW_DESIGN_SYSTEM`.
3. **Settings → Functions:** question generation runs for up to 300 seconds, so check your plan allows that duration.
4. Deploy.

## 4. Check after deploying

- [ ] Sign up as a parent, confirm the email, add a child, and log in as the child.
- [ ] As an admin, open each admin page. Generate a small batch of questions (this costs a few cents), review them and publish.
- [ ] As the child, practise a topic and sit a published mock.
- [ ] As the parent, open the dashboard, the planner and the progress report.
- [ ] Response headers include `X-Frame-Options: DENY` and `Strict-Transport-Security`.
- [ ] `/design-system` returns 404.
- [ ] Sign in with a wrong password repeatedly: after 10 tries the app asks you to wait 15 minutes.

## Rolling back

Vercel can promote any earlier deployment. Migrations only add things; none of them deletes data. If you need to undo one, write a new migration rather than editing an applied file.
