# Elevate — Technical Architecture

> Elevate Your Learning. Empower Your Future.

AI-powered 11+ preparation platform for UK children and their parents.
The defining constraint is **cost**: Claude writes content once; PostgreSQL serves it to every student forever.

---

## 1. Overall architecture

```mermaid
flowchart LR
  subgraph Browser
    S[Student UI]
    P[Parent UI]
    A[Admin UI]
  end

  subgraph Vercel["Next.js 16 on Vercel"]
    PX[proxy.ts<br/>session refresh + role gate]
    RSC[Server Components<br/>read data]
    SA[Server Actions / Route Handlers<br/>validated writes]
    subgraph Services["src/services (server-only)"]
      QS[questions / quizzes]
      AN[analytics / study-planner]
      AI[ai/* service layer]
    end
  end

  subgraph Supabase
    AUTH[Auth]
    DB[(PostgreSQL<br/>+ Row Level Security)]
    ST[Storage<br/>diagrams, reports]
  end

  CL[Anthropic Claude API]

  S & P & A --> PX --> RSC & SA
  RSC & SA --> Services
  QS & AN --> DB
  AI --> CL
  AI --> DB
  Services --> AUTH
  Services --> ST
```

**Principles**

| Principle | How it is enforced |
|---|---|
| Secrets never reach the browser | `ANTHROPIC_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are read only in files that `import "server-only"`; the build fails if a client component imports them. |
| Two layers of authorisation | Every server action checks the caller's role **and** Postgres RLS re-checks it, so a bug in one layer is not a data leak. |
| Claude only where it adds value | Only `src/services/ai/*` may import the Anthropic SDK. Fetching questions, marking, dashboards and charts are plain SQL + TypeScript. |
| Provider-swappable AI | Services depend on an `AIProvider` interface (`generateStructured`, `countUsage`); `AnthropicProvider` is the only implementation today. |
| Shared content vs. personal records | Content tables (`subjects` … `questions`, `mock_exams`) are written by admins, read by everyone signed in. Personal tables (`quiz_attempts`, `student_answers`, …) are readable only by the student, their linked parents and admins. |

**Request types**

- *Reads* (dashboards, question sets, results): Server Components query Supabase with the user's session → RLS applies.
- *Writes* (submit answer, create plan): Server Actions validate with Zod → service → Supabase (user session).
- *Privileged jobs* (AI generation, publishing, analytics roll-ups): admin-only server actions use the service-role client after an explicit `requireRole("admin")` check, and write an `audit_logs` row.

---

## 2. Folder structure

```
elevate-career/
├─ docs/                     architecture, env vars, migration notes
├─ supabase/
│  ├─ migrations/            numbered SQL: schema, RLS, functions
│  └─ seed/                  subjects/topics taxonomy, AI price table
└─ src/
   ├─ proxy.ts               auth session refresh + route role guard
   ├─ app/
   │  ├─ (marketing)/        public homepage, pricing, about
   │  ├─ (auth)/             login, signup, parent → child onboarding
   │  ├─ student/            dashboard, subjects, practice, exams, achievements
   │  ├─ parent/             children, progress, plans, reports
   │  ├─ admin/              users, taxonomy, question bank, generator,
   │  │                      review queue, mock builder, AI usage
   │  ├─ design-system/      living style guide (dev reference)
   │  └─ api/                route handlers (PDF reports, webhooks)
   ├─ components/
   │  ├─ ui/                 shadcn/ui primitives (button, card, …)
   │  ├─ brand/              logo, brand marks
   │  ├─ layout/             app shell, sidebars, top bars
   │  ├─ dashboard/          stat cards, progress rings, subject cards
   │  ├─ learning/           lesson renderers
   │  ├─ quiz/               quiz engine UI
   │  ├─ examination/        exam timer, navigator, review flags
   │  └─ charts/             Recharts wrappers in brand colours
   ├─ services/              server-only business logic
   │  ├─ ai/                 provider, generation, validation, explanations,
   │  │                      recommendations, study plans, usage metering
   │  ├─ questions/          bank queries, lifecycle, dedupe, selection engine
   │  ├─ quizzes/            attempts, marking, mock exams
   │  ├─ analytics/          topic stats, progress roll-ups
   │  └─ study-planner/      plans, tasks, rule-based recommendations
   ├─ lib/
   │  ├─ supabase/           browser, server, admin (service-role) clients
   │  ├─ auth/               getUser, requireRole
   │  ├─ validations/        Zod schemas shared by forms & server
   │  ├─ env.ts              typed, validated environment variables
   │  └─ utils.ts            cn() and small helpers
   ├─ types/                 domain + generated Supabase types
   └─ hooks/                 client hooks (timers, quiz state)
```

---

## 3. Database relationship diagram

```mermaid
erDiagram
  auth_users ||--|| profiles : "1:1"
  profiles ||--o| parent_profiles : "role=parent"
  profiles ||--o| student_profiles : "role=student"
  parent_profiles ||--o{ parent_students : links
  student_profiles ||--o{ parent_students : links

  subjects ||--o{ topics : has
  topics ||--o{ subtopics : has
  topics ||--o{ lessons : has
  subjects ||--o{ questions : ""
  topics ||--o{ questions : ""
  subtopics |o--o{ questions : ""
  questions ||--o{ answer_options : has
  questions ||--o{ question_tags : has
  questions ||--o{ question_reviews : "review trail"
  question_generation_jobs ||--o{ questions : produced
  question_generation_jobs ||--o{ ai_usage_logs : metered

  student_profiles ||--o{ quiz_attempts : takes
  quiz_attempts ||--o{ student_answers : contains
  questions ||--o{ student_answers : "answered (never copied)"
  mock_exams ||--o{ mock_exam_questions : contains
  questions ||--o{ mock_exam_questions : "reused"
  mock_exams ||--o{ quiz_attempts : "mode=mock"
  quiz_attempts ||--o| exam_results : "mock result"
  student_profiles ||--o{ student_topic_stats : "rolled-up accuracy"

  parent_profiles ||--o{ study_plans : creates
  student_profiles ||--o{ study_plans : "for"
  study_plans ||--o{ study_tasks : has
  student_profiles ||--o{ student_achievements : earns
  achievements ||--o{ student_achievements : ""
  parent_profiles ||--o{ subscriptions : pays

  ai_generated_content }o--|| ai_usage_logs : ""
  profiles ||--o{ audit_logs : "admin actions"
```

**Key design decisions**

- **UUID primary keys, `created_at`/`updated_at` everywhere**, foreign keys with explicit `on delete` behaviour.
- **`profiles`** replaces a separate `users` table: it is keyed by `auth.users.id` and carries `role` (`student | parent | admin`).
- **Children's minimal data:** `student_profiles` stores a display name, year group and target exam region only — no surname, date of birth, school or email. Children sign in with a parent-created username + password (Supabase Auth with a non-routable synthetic email), so no child email address is ever collected.
- **Question lifecycle** enum: `draft → ai_validated → pending_review → approved → published → archived` (+ `rejected`). RLS lets students read only `approved` and `published`.
- **No per-student copies:** `student_answers` references `questions.id`; a question row is shared by every attempt and every mock exam.
- **`content_hash` + normalised stem** on `questions` with a trigram index (`pg_trgm`) for duplicate / near-duplicate detection.
- **`student_topic_stats`** (accuracy, attempts, last seen, mastery) is updated on each submission so dashboards, the selection engine and rule-based recommendations are fast SQL reads.
- **`audit_logs`** records publish / reject / archive / role changes / generation jobs with actor, entity and diff.
- **`app_settings`** holds tunables: monthly AI budget, per-job limits, weak-topic threshold, default model, and the **AI price table** (seeded from Anthropic's published pricing and editable by admins, so cost estimates never depend on hard-coded numbers).

---

## 4. AI content generation workflow

```mermaid
sequenceDiagram
  autonumber
  actor Admin
  participant UI as Admin generator
  participant Gen as QuestionGenerationService
  participant Val as QuestionValidationService
  participant DB as Postgres
  participant Claude

  Admin->>UI: subject, topic, difficulty, type, count…
  UI->>Gen: createJob(params)
  Gen->>DB: check inventory + monthly budget
  alt bank already has enough approved questions
    Gen-->>UI: "N suitable questions exist — generate anyway?"
  end
  Gen->>DB: insert question_generation_jobs (queued)
  loop chunks of ~10 questions
    Gen->>Claude: structured-output request (JSON schema)
    Claude-->>Gen: questions JSON + token usage
    Gen->>DB: ai_usage_logs (tokens, cost)
    Gen->>Val: validate(chunk)
    Val->>Val: deterministic checks
    Note right of Val: schema, required fields,<br/>answer ∈ options, unique options,<br/>numeric answers recomputed where possible,<br/>near-duplicate vs bank (pg_trgm)
    Val->>Claude: independent solve (no answer key) — optional, cheap
    Note right of Val: disagreement ⇒ flag<br/>"explanation/answer mismatch" or "ambiguous"
    Val->>DB: insert questions (pending_review) + validation report
  end
  Admin->>UI: review queue: preview, edit, approve, reject, regenerate, bulk-approve
  UI->>DB: status → approved / published, question_reviews + audit_logs
```

**Cost controls**

1. **Inventory first** — the generator shows existing approved counts per topic/difficulty and warns before generating duplicates of what the bank already covers.
2. **Batching** — many questions per request; large jobs can use the Message Batches API (asynchronous, ~50% cheaper).
3. **Prompt caching** — the long, fixed system prompt (style guide, schema, 11+ conventions) is cached across chunks.
4. **Structured outputs** — JSON-schema-constrained responses eliminate retry-on-parse-failure waste.
5. **Budget guard** — each job estimates cost up front and is refused if it would exceed the configured monthly cap.
6. **Metering** — every call writes `ai_usage_logs` (model, input/output/cache tokens, cost) feeding the admin AI-usage dashboard.
7. **Never at runtime for students** — practice, marking, results and stored explanations are database reads.

**As built in Phase 7** (differences from the plan above):

- Tables are `ai_settings`, `generation_jobs` and `ai_usage_logs` (migration 0005), not `app_settings`.
- A job runs **one batch per server call** (10 questions, or 1 lesson), driven by the job page while it
  is open, so no request comes near Vercel's time limit. A database lease stops two tabs running the
  same batch; closing the page pauses the job and reopening it continues.
- The budget is checked **before every batch**, not just when the job starts, against the actual spend
  so far this month.
- Questions that pass every check are saved as `ai_validated`; questions with a flag (independent
  check disagrees or finds it ambiguous, a near-duplicate, a failed deterministic check) are saved as
  `draft` with the reasons in `questions.validation`. Both go to **Admin → Questions → Review queue**.
  Nothing is approved or published without an admin.
- The provider interface is `src/services/ai/provider.ts` (`AiProvider.structured()`); `anthropicProvider`
  is the real one and `fakeProvider` exists only for automated tests (see `docs/ENVIRONMENT.md`).
- Message Batches and prompt caching are not used yet: at about 10 questions per request the fixed
  prompt is below the caching minimum, and admins want to see results while they wait.

**Model choice** — the default model is stored in `app_settings` and selectable per job, so the admin can trade quality against cost (e.g. a high-capability model for generation, a cheaper one for the independent-solve check) without code changes.

---

## 5. UI/UX design system

| Token | Value | Use |
|---|---|---|
| `primary` | `#2563EB` | main actions, links, focus rings, Mathematics |
| `secondary` | `#14B8A6` | success, progress, English |
| `accent` | `#8B5CF6` | highlights, achievements, Verbal Reasoning |
| `warm` | `#F59E0B` | streaks, stars, Non-Verbal Reasoning |
| `background` | `#F8FAFC` | page background |
| `card` | `#FFFFFF` | surfaces |
| `foreground` | `#1E293B` | main text |
| `muted-foreground` | `#64748B` | secondary text |
| `success / warning / destructive` | `#16A34A / #D97706 / #DC2626` | feedback states |

- **Type:** Inter (self-hosted via `next/font`), tabular numbers for scores and timers.
- **Shape:** 16 px card radius, 12 px controls, full-round pills and progress rings.
- **Elevation:** two soft shadows (`shadow-card`, `shadow-card-hover`); no hard borders on cards.
- **Two tones, one system:**
  - *Student* — brighter gradient hero cards, illustrations, larger targets, celebratory feedback.
  - *Parent / Admin* — white cards, dense tables, Recharts analytics, neutral tone.
- **Accessibility:** WCAG 2.2 AA contrast, visible focus rings, full keyboard support in quiz and exam, `prefers-reduced-motion` honoured.
- **Living reference:** `/design-system` renders every token and component.

---

## 6. Phase-by-phase plan

| # | Phase | Deliverables | Done when |
|---|---|---|---|
| 1 | Setup, branding, design system | deps, tokens, Inter, logo, shadcn/ui, dashboard primitives, env validation, Supabase clients, `/design-system` | build + lint pass; style guide renders |
| 2 | Homepage & navigation | marketing site, responsive nav, footer | Lighthouse a11y ≥ 95 |
| 3 | Auth & roles | sign-up/in, parent creates child logins, `proxy.ts` guards, `requireRole` | each role reaches only its area |
| 4 | Student & parent dashboards | UI with clearly-labelled sample data | matches design references |
| 5 | Subjects, topics, lessons | taxonomy tables + admin CRUD + student browsing | admin edits appear live |
| 6 | Database & question bank | full schema, RLS, seed, bank browse/filter/search/archive | RLS tests pass for every role |
| 7 | Claude generation & validation | lesson generator (drafts, admin publishes), question generator UI, job pipeline, validators, review queue, inventory | 100-question job end-to-end, all metered |
| 8 | Practice engine & marking | selection engine, quiz UI, feedback, retry-incorrect, stats roll-up | no Claude call on any student path |
| 9 | Mock exams | builder, timed exam room, mark-for-review, results analysis | auto-marked results match expected |
| 10 | Study planner & analytics | plans, tasks, rule-based recommendations, PDF reports | weak-topic rule creates tasks |
| 11 | Admin dashboard & AI usage | users, subscriptions, platform stats, cost dashboard | costs reconcile with usage logs |
| 12 | Security, performance, deploy | RLS audit, rate limiting, CSP, load test, Vercel deploy | production checklist complete |

Sample data used before Phase 6 is labelled in the UI with a **"Sample data"** badge until the feature is wired to the database.
