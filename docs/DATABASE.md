# Database migrations

Elevate's database lives in Supabase (Postgres). Schema changes are plain SQL files in
[`supabase/migrations/`](../supabase/migrations), numbered and applied **in order, once each**.
Each has a read-only check script in [`supabase/checks/`](../supabase/checks).

| # | File | What it adds | Status |
|---|---|---|---|
| 0001 | `0001_identity_and_roles.sql` | roles, profiles, parent/student profiles, parent–child links, audit log, RLS | Phase 3 |
| 0002 | `0002_role_assignment_on_update.sql` | assigns student/admin roles when the server sets `app_metadata` (fixes child accounts) | Phase 3 |
| 0003 | `0003_curriculum.sql` | subjects, topics, subtopics, lessons (+ seed of the four subjects and 34 spec topics) | Phase 5 |
| 0004 | `0004_question_bank.sql` | questions, answer options, tags, review history, lifecycle rules, coverage view (+ `pg_trgm`) | Phase 6 |
| 0005 | `0005_ai_generation.sql` | AI settings (budget, model, prices), generation jobs, AI usage log | Phase 7 |
| 0006 | `0006_practice.sql` | practice sessions, student answers, per-topic stats, marking and question-selection functions | Phase 8 |
| 0007 | `0007_mock_exams.sql` | mock exams, their questions, sittings and answers; marking and results functions | Phase 9 |
| 0008 | `0008_planner_analytics.sql` | study planner tasks, admin learning rules, progress analytics function | Phase 10 |
| 0009 | `0009_rate_limits.sql` | hashed rate-limit counters for log-in, sign-up and child creation (server-only) | Phase 12 |
| 0010 | `0010_visual_question_hash.sql` | duplicate check (content_hash) also covers the diagram, so visual questions with the same wording can coexist | Content |

## How to apply a migration

1. Open your project at [supabase.com/dashboard](https://supabase.com/dashboard) → **SQL Editor** → **New query**.
2. Open the migration file in VS Code, select all (`Ctrl+A`), copy, and paste into the editor.
3. Click **Run**. If Supabase warns about a "potentially destructive operation", that's the
   `revoke` statements that remove default access; confirm and run.
4. Expect **"Success. No rows returned."** The file runs inside `begin … commit`, so if anything
   fails, nothing is applied: fix the cause and run it again.
5. New query → paste the matching file from `supabase/checks/` → **Run**. Every row must show
   `ok = true`.

Never edit a migration that has already been applied; add a new numbered file instead.

## Security model (0001)

- **Roles** (`student`, `parent`, `admin`) are read from `auth.users.raw_app_meta_data`, which
  only the server can set with the secret key. Anything a browser sends at sign-up
  (`raw_user_meta_data`) is used for the display name only and can never grant a role.
- **Sign-up creates a parent.** A trigger (`handle_new_user`) creates the `profiles` and
  `parent_profiles` rows in the same transaction as the auth user.
- **Students are created by the server** for a signed-in parent, with `app_metadata`
  `{role: "student", username, year_group, parent_id, display_name}`. Supabase inserts the auth
  user first and writes `app_metadata` in a follow-up update, so the 0002 trigger
  (`handle_user_role_change`) does the conversion: it switches the profile to `student` and creates
  `student_profiles` and the `parent_students` link in the same transaction. If anything fails,
  the whole account creation is rolled back. The app also re-checks the link after creating a
  child and deletes the account if it is missing.
- **Admins are promoted by hand** (below); the trigger refuses to create one.
- **Row Level Security** is on for every table. Browsers can read their own rows, parents can read
  their own children, and admins can read everything. Browsers can update only `display_name`
  (their own) and a child's `year_group`, `target_region` and `avatar_key` (their own children).
  Roles, usernames and links can't be changed from the browser.
- **`audit_logs`** is readable by admins and written only by server code.
- Deleting an auth user cascades to their profile rows and links. Account closure isn't built yet;
  when it is, it must delete the children's auth users too, or they'd be left without a parent.

These rules were tested against a local Postgres (35 checks for 0001, 10 for 0002, reproducing
Supabase's insert-then-update sequence). Phase 3's sign-in flows are also tested end to end against the real
project (see the Phase 3 commit).

## Curriculum (0003)

- Signed-in users read **active** subjects, topics and subtopics and **published** lessons; hiding a
  subject hides everything under it. Admins read everything.
- Only admins can write, enforced by RLS policies on their own session (`is_admin()`), in addition to
  the `requireRole("admin")` check in every server action. Every change is audit-logged.
- Deletes are blocked while children exist (a subject with topics, a topic with lessons); hide
  items instead. Deleting a topic removes its subtopics; a deleted subtopic is cleared from lessons.
- Lessons are Markdown, rendered without raw HTML or images.

## Question bank (0004)

- **Lifecycle** (spec §13): `draft → ai_validated → pending_review → approved → published → archived`,
  plus `rejected` for questions a reviewer turns down (restorable to draft). A trigger refuses any
  other change, even a direct `UPDATE`. Rejecting needs a reason.
- **Ready means complete.** An approved or published question must have an explanation and a valid
  answer: exactly one correct option (2–6 options) for multiple choice and visual questions, the
  options True/False for true-or-false, and at least one accepted answer (numbers only for numerical
  questions) for typed answers; visual questions need a diagram. Checked at commit, so editing a live
  question can never leave it broken.
- **No duplicates.** Options in one question must differ, and an identical question (same type,
  wording, options and answers, ignoring case and spacing) can't exist twice in a topic unless one
  is rejected or archived. `find_similar_questions()` uses `pg_trgm` to flag near-duplicates.
- **Admins only.** Students and parents can't read the question tables at all, so answers and
  explanations never reach a browser early. Phase 8 adds a function that serves published questions
  without their answers.
- Writes go through `save_question()` and `set_question_status()`, which keep a question, its
  options, tags and review history consistent in one transaction. `question_reviews` is append-only.
- Questions are never hard-deleted after they leave draft (and a topic with questions can't be
  deleted): archive them instead.
- Diagrams are SVG text, shown only through an `<img>` tag, where browsers never run scripts.

## AI generation (0005)

- **`ai_settings`** is a single row: generation on/off, monthly budget (USD), most items per job,
  the independent answer check, the model ID and its prices per million tokens. Admins edit it on
  **Admin → AI**. Check the prices against Anthropic's pricing page when they change; every cost
  shown in the app is computed from them.
- **`generation_jobs`** records every request to generate questions or lessons: who asked, what for,
  progress counters, tokens and cost. Jobs run one batch (10 questions or 1 lesson) per server call
  while the job page is open; `claim_generation_job()` takes a short lease so two tabs can't run the
  same batch. Jobs are never deleted.
- **`ai_usage_logs`** has one row per Claude call (including failures): purpose, model, tokens,
  cost, stop reason. Only the server writes it (service role); admins can read it.
- Generated questions are saved as `ai_validated` (every check passed) or `draft` (flagged), never
  approved or published. `questions.validation` keeps what the checks found. An admin must review
  and publish each one.
- The server refuses to start a batch when generation is off or the batch could take this month's
  spend over the budget (`ai_spend_this_month()`, callable by the service role only).

Check it with `supabase/checks/0005_verify.sql` (every row should be `ok = true`).

## Practice (0006)

- **`quiz_attempts`** is one practice session: the student, topic, optional difficulty and
  subtopic, optional time limit, the chosen question ids in order, and running totals.
  **`student_answers`** has one row per answered question, with the mark. Questions are shared,
  never copied (spec §5C).
- **`student_topic_stats`** keeps answered/correct totals per student and topic for dashboards and
  recommendations.
- **Students still can't read `questions` or `answer_options`.** They get questions only through
  `get_attempt()`, which sends no correct answer or explanation until the question is answered (or
  the session is finished). Multiple-choice options are shuffled per session.
- **Marking is done by the database** in `submit_answer()`: option questions by the chosen option,
  numerical answers as numbers (`1,200` = `1200`), text and sequences ignoring case, spacing and a
  final full stop. An answer can't be changed once marked.
- **Question selection** (`start_practice()`): published questions in the topic (and subtopic,
  difficulty), for the student's year or younger, least recently seen first, then random.
- Timed sessions refuse answers 15 seconds after the time limit and close themselves.
- `start_retry()` starts a new session with the questions a student got wrong or skipped.
- Students, their parents and admins can read attempts, answers and stats; nobody writes them
  except through these functions. A student may start at most 60 sessions an hour.

Check it with `supabase/checks/0006_verify.sql`.

## Mock exams (0007)

- **`mock_exams`** (title, instructions, time limit, optional year group, `draft → published →
  archived`) and **`mock_exam_questions`** (ordered). Only approved or published questions can be
  added, and only while the mock is a draft; a mock needs at least one question to be published.
  The same question can be in many mocks. A mock that has been sat can't be deleted, only archived.
- **`mock_attempts`** is one sitting: a snapshot of the paper, a deadline, and the result.
  **`mock_answers`** holds the student's current answer and "mark for review" flag per question,
  changeable until the paper is handed in. One open sitting per student per mock.
- **`save_mock_answer()`** saves; **`submit_mock()`** hands in and marks (same rules as practice);
  a sitting whose time is up is marked automatically the next time anything touches it.
  **`get_mock_attempt()`** sends no correct answers until the paper is marked, then adds results by
  subject and by topic (weakest first). Mock answers also count in `student_topic_stats`.
- Students see published mocks for their year or younger (`available_mocks()`) but never the
  question list; parents see mocks and results their child has sat; admins manage everything.
  Students may start at most 20 sittings a day.

Check it with `supabase/checks/0007_verify.sql`.

## Planner and analytics (0008)

- **`learning_settings`**: one row of admin-editable rules (Admin → Settings). A topic is *weak* below `weak_threshold`% after `weak_min_answers` answers, and *mastered* at `mastery_threshold`%+ after `mastery_min_answers` answers. `daily_target` is activities per day.
- **`study_tasks`**: a parent's plan for a child. Each task has an activity (`practice` a topic, read a `lesson`, sit a `mock`, or free-form `revision`), a due date, optional notes and, for practice, a target number of questions.
  - Parents add, edit and delete tasks only for their own children (RLS with `is_parent_of`). Students can only tick tasks off, through `set_study_task_done(task, done)`.
  - A trigger fills the subject from the topic or lesson, only accepts published lessons and mocks, keeps due dates within the next four months, and limits a child to 100 new tasks an hour.
  - Progress is computed, not stored. Practice tasks count questions answered in the topic since the task was set. Mock tasks complete when the paper is handed in. Lessons and revision complete when ticked off.
- **`student_overview(student)`**: everything the dashboards and reports show, as JSON. That covers totals, accuracy trend, this week's activity by day, streak, per-subject mastery, weak topics, recommendations, recent practice and mocks, and tasks. It uses UK dates, with weeks starting on Monday. Only the student, their parent or an admin may call it.
- **Recommendations are rule-based.** They list weak topics first, then topics not practised for two weeks, then the next unstarted topic in each subject. Only topics with published questions for the child's year are suggested. No AI is called.
- **`student_tasks(student, from, to)`**: the planner's week view (up to two months at a time).
- Parents can now see **published** mock titles, so they can plan them. The question lists stay admin-only.

Check it with `supabase/checks/0008_verify.sql`.

## Rate limits (0009)

- **`rate_limits`** holds counters keyed by an HMAC-SHA-256 hash, so no email, username or IP address is stored. Browsers have no access to it. Only the server (service role) calls `rate_limit()` and `rate_limit_reset()`.
- Limits (in `src/lib/rate-limit.ts`):
  - failed log-ins: 10 per account and 50 per visitor IP in 15 minutes
  - parent sign-ups: 5 per IP an hour
  - child accounts: 20 per parent a day
- If the migration isn't applied, the app allows attempts and logs a warning, so sign-in keeps working.

Check it with `supabase/checks/0009_verify.sql`.

## Duplicate check counts the diagram (0010)

`save_question()` now adds an md5 of `diagram_svg` to `content_hash`. Questions without a diagram hash exactly as before, so no stored hash changes.

## Content imports

`supabase/content/question_bank_v1.sql` adds the GL-style question bank: 120 questions, 12 lessons and 2 mock papers (Year 5 and Year 6), all published and owned by the first admin account. It is generated by `scripts/question-bank/build-sql.mjs` from the bank JSON, so edit the bank and rebuild rather than editing the SQL. Run it in the SQL Editor after 0010. It is one transaction and safe to run again: rows already imported (questions tagged `bank-<id>`, lessons by title in their topic, mocks by title) are skipped.

## Making yourself an admin

Admins can't sign up as admins. After you've created a normal parent account through the site,
run this in the SQL Editor, replacing the email (migration 0002 syncs the profile automatically):

```sql
update auth.users
set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}'
where email = 'you@example.com';
```

Sign out and back in afterwards so your session picks up the new role.
