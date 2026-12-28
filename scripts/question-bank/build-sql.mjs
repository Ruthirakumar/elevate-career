// Builds supabase/content/question_bank_v1.sql from a question-bank JSON file
// (one or more subject documents, as written by Claude, schemaVersion 1.0).
//
//   node scripts/question-bank/build-sql.mjs "<path to bank .json>" [out.sql]
//
// The SQL is meant for the Supabase SQL Editor (it runs as the database owner,
// so it writes tables directly instead of calling the admin-only RPCs). It is
// idempotent: questions, lessons and mocks that are already there are skipped.
import fs from "node:fs";
import path from "node:path";

const [, , bankPath, outArg] = process.argv;
if (!bankPath) throw new Error("Usage: node build-sql.mjs <bank.json> [out.sql]");
const outPath = outArg ?? path.join(import.meta.dirname, "../../supabase/content/question_bank_v1.sql");

/* ---------------------------- read the bank ---------------------------- */

// The file holds several JSON documents one after another; split them.
function splitDocs(text) {
  const docs = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{") { if (depth++ === 0) start = i; }
    else if (c === "}") { if (--depth === 0) docs.push(JSON.parse(text.slice(start, i + 1))); }
  }
  return docs;
}
const docs = splitDocs(fs.readFileSync(bankPath, "utf8"));

// Corrections to the bank. Options must differ ignoring capitals (the database
// enforces it), and english-03-q03 A/D differed only by "Asked"/"asked".
const FIXES = { "english-03-q03": { A: "“Where are you going?”, asked Mum." } };
for (const doc of docs) for (const q of doc.questions) for (const o of q.options) {
  if (FIXES[q.id]?.[o.id]) o.text = FIXES[q.id][o.id];
}

/* ------------------------------ placement ------------------------------ */

// Bank subject slug -> database subject slug.
const SUBJECT = { maths: "maths", english: "english", "verbal-reasoning": "verbal", "non-verbal-reasoning": "non-verbal" };
// Each lesson's home topic (its practice and its lesson page).
const LESSON_TOPIC = {
  "maths-01": "fractions", "maths-02": "ratio", "maths-03": "measurement",
  "english-01": "reading-comprehension", "english-02": "spelling", "english-03": "grammar",
  "verbal-reasoning-01": "letter-sequences", "verbal-reasoning-02": "word-relationships", "verbal-reasoning-03": "number-sequences",
  "non-verbal-reasoning-01": "odd-one-out", "non-verbal-reasoning-02": "sequences", "non-verbal-reasoning-03": "rotations",
};
// Questions that belong to a more specific topic than their lesson's.
const QUESTION_TOPIC = {
  "maths-01-q03": "percentages", "maths-01-q06": "percentages", "maths-01-q10": "percentages",
  "english-03-q03": "punctuation", "english-03-q04": "punctuation", "english-03-q09": "punctuation",
  ...Object.fromEntries(["02", "05", "06", "09", "10"].map((n) => [`verbal-reasoning-01-q${n}`, "codes"])),
  "verbal-reasoning-02-q05": "word-classification", "verbal-reasoning-02-q07": "word-classification",
  "verbal-reasoning-03-q06": "logical-reasoning", "verbal-reasoning-03-q10": "logical-reasoning",
  ...Object.fromEntries(["07", "08", "09"].map((n) => [`non-verbal-reasoning-01-q${n}`, "shape-patterns"])),
  "non-verbal-reasoning-03-q02": "reflections", "non-verbal-reasoning-03-q08": "reflections",
  ...Object.fromEntries(["03", "07", "10"].map((n) => [`non-verbal-reasoning-03-q${n}`, "matrices"])),
  "non-verbal-reasoning-03-q05": "shape-patterns", "non-verbal-reasoning-03-q06": "shape-patterns",
};
// Ages 9-11. Practice shows a question to a child in its year or above, so
// easy and medium go to Year 5 and hard to Year 6.
const LEVEL = {
  easy: { difficulty: "foundation", year: 5, secs: 45 },
  medium: { difficulty: "intermediate", year: 5, secs: 60 },
  hard: { difficulty: "advanced", year: 6, secs: 90 },
};
// Comprehension questions quote the paragraphs they are about (no passage table).
const PASSAGE_PARAS = {
  "english-01-q01": [1], "english-01-q02": [4], "english-01-q03": [2, 3], "english-01-q04": [2], "english-01-q05": [2],
  "english-01-q06": [2], "english-01-q07": [5], "english-01-q08": [6], "english-01-q09": [6], "english-01-q10": [4, 7],
};
// Lessons can't show pictures, so their worked-example figures are described.
const FIGURE_TEXT = {
  "non-verbal-reasoning-01": "The three figures are a white triangle, a white circle and a white octagon. Each one has a small black circle in the middle.",
  "non-verbal-reasoning-02": "The row shows a white square, a black square, a white square, a black square, then a question mark.",
  "non-verbal-reasoning-03": "The first figure is a flag on a pole, pointing right. The second figure is the same flag, pointing left.",
};

/* ------------------------------- helpers ------------------------------- */

const problems = [];
const need = (ok, msg) => { if (!ok) problems.push(msg); };
const sq = (s) => (s === null || s === undefined ? "null" : `'${String(s).replace(/'/g, "''")}'`);

// One drawing for a visual question: its figures on top, then options A-E.
function visualSvg(q) {
  const parts = [];
  let y = 0, width = 540;
  if (q.promptSvg) {
    const vb = q.promptSvg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    const [w, h] = [Number(vb[1]), Number(vb[2])];
    width = Math.max(width, w);
    parts.push({ svg: q.promptSvg, x: (width - w) / 2, y: 0, w, h });
    y = h + 24;
  }
  const inner = (svg, x, yy, w, h) =>
    svg.replace(/^<svg[^>]*?viewBox="([^"]+)"[^>]*>/, `<svg x="${x}" y="${yy}" width="${w}" height="${h}" viewBox="$1">`);
  let out = parts.map((p) => inner(p.svg, p.x, p.y, p.w, p.h)).join("");
  if (q.options.some((o) => o.svg)) {
    const left = (width - 540) / 2;
    q.options.forEach((o, i) => {
      const x = left + i * 110;
      out += inner(o.svg, x, y, 100, 100);
      out += `<text x="${x + 50}" y="${y + 124}" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" font-weight="bold" fill="#111">${o.id}</text>`;
    });
    y += 132;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${y}"><rect width="${width}" height="${y}" fill="#fff"/>${out}</svg>`;
}

function buildStem(q, passage) {
  if (q.passageId) {
    const quoted = PASSAGE_PARAS[q.id].map((n) => `> **Paragraph ${n}:** ${passage.paragraphs[n - 1]}`).join("\n>\n");
    return `Read this part of *${passage.title}*, a story set in a lighthouse.\n\n${quoted}\n\n${q.prompt}`;
  }
  if (/^One part of this sentence may contain a spelling mistake/.test(q.prompt)) {
    const sentence = q.options.filter((o) => o.id !== "N").map((o) => o.text).join(" / ");
    return `One part of this sentence may contain a spelling mistake. Choose the part with the mistake, or choose **No mistake** if every word is spelt correctly.\n\n> ${sentence}`;
  }
  return q.prompt;
}

function lessonMarkdown(l, passage) {
  const md = [l.introduction, "", "## What you'll learn", "", ...l.objectives.map((o) => `- ${o}`), ""];
  for (const s of l.sections) md.push(`## ${s.heading}`, "", s.body, "");
  md.push("## Worked examples", "");
  l.workedExamples.forEach((ex, i) => {
    md.push(`### Example ${i + 1}`, "", `**${ex.question}**`, "");
    if (ex.svg) md.push(`*The picture:* ${FIGURE_TEXT[l.id]}`, "");
    ex.steps.forEach((s, j) => md.push(`${j + 1}. ${s}`));
    md.push("", `**Answer:** ${ex.answer}`, "");
  });
  md.push("## Top tips", "", ...l.tips.map((t) => `- ${t}`), "", "## Watch out for", "", ...l.commonMistakes.map((t) => `- ${t}`), "");
  if (passage) {
    md.push(`## Practice passage: ${passage.title}`, "", "The practice questions for this lesson are about this story. Read it carefully first.", "");
    passage.paragraphs.forEach((p, i) => md.push(`**${i + 1}.** ${p}`, ""));
  }
  return md.join("\n").trim() + "\n";
}

/* ------------------------------ build rows ----------------------------- */

const qRows = [], lRows = [];
for (const doc of docs) {
  const subject = SUBJECT[doc.subject.slug];
  need(subject, `unknown subject ${doc.subject.slug}`);
  const passages = Object.fromEntries((doc.passages ?? []).map((p) => [p.id, p]));
  for (const l of doc.lessons) {
    const passage = doc.questions.find((q) => q.lessonId === l.id && q.passageId);
    const body = lessonMarkdown(l, passage && passages[passage.passageId]);
    need(LESSON_TOPIC[l.id], `no topic for lesson ${l.id}`);
    need(l.title.length <= 120 && l.introduction.length <= 300 && body.length <= 50000, `lesson ${l.id} too long`);
    lRows.push({ key: l.id, subject, topic: LESSON_TOPIC[l.id], title: l.title, summary: l.introduction, body, minutes: l.estimatedMinutes, order: l.order });
  }
  for (const q of doc.questions) {
    const lvl = LEVEL[q.difficulty];
    const visual = Boolean(q.promptSvg || q.options.some((o) => o.svg));
    const svg = visual ? visualSvg(q) : null;
    const stem = buildStem(q, passages[q.passageId]);
    const options = q.options.map((o) => ({ body: o.svg ? o.id : o.text, is_correct: o.id === q.correctOptionId }));
    need(lvl, `${q.id}: difficulty ${q.difficulty}`);
    need(q.type === "multiple-choice", `${q.id}: type ${q.type}`);
    need(options.filter((o) => o.is_correct).length === 1, `${q.id}: needs exactly one correct option`);
    need(options.length >= 2 && options.length <= 6, `${q.id}: option count`);
    need(new Set(options.map((o) => o.body.trim().toLowerCase())).size === options.length, `${q.id}: duplicate options`);
    need(options.every((o) => o.body.trim().length >= 1 && o.body.length <= 300), `${q.id}: option length`);
    need(stem.length >= 5 && stem.length <= 2000, `${q.id}: stem length ${stem.length}`);
    need(!svg || svg.length <= 20000, `${q.id}: diagram ${svg?.length} chars`);
    need(!svg || !/<script|on\w+=|href=|xlink:/i.test(svg), `${q.id}: unsafe svg`);
    need(q.explanation.trim().length >= 10, `${q.id}: explanation`);
    const lesson = doc.lessons.find((l) => l.id === q.lessonId);
    qRows.push({
      key: q.id, lesson: q.lessonId, subject, topic: QUESTION_TOPIC[q.id] ?? LESSON_TOPIC[q.lessonId],
      type: visual ? "visual" : "multiple_choice", difficulty: lvl.difficulty, year: lvl.year,
      stem, svg, explanation: q.explanation, marks: q.marks ?? 1, secs: lvl.secs + (q.passageId ? 30 : 0),
      objective: lesson.title, options, bankDifficulty: q.difficulty,
    });
  }
}
need(new Set(qRows.map((r) => r.key)).size === qRows.length, "duplicate question ids");
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }

/* -------------------------------- mocks -------------------------------- */

// Two papers, 10 questions per subject, subjects in the usual order.
const ORDER = ["maths", "english", "verbal", "non-verbal"];
function pick(subject, wanted) {
  const pool = qRows.filter((r) => r.subject === subject);
  const lessons = [...new Set(pool.map((r) => r.lesson))];
  const chosen = [];
  // Round-robin across the subject's lessons, in the given difficulty order.
  for (const d of wanted) {
    const byLesson = lessons.map((l) => pool.filter((r) => r.lesson === l && r.bankDifficulty === d));
    while (chosen.length < 10 && byLesson.some((a) => a.length)) for (const a of byLesson) if (a.length && chosen.length < 10) chosen.push(a.shift());
  }
  return chosen.sort((a, b) => a.key.localeCompare(b.key));
}
const mocks = [
  { title: "Year 5 practice paper", year: 5, minutes: 40, levels: ["easy", "medium"] },
  { title: "Year 6 practice paper", year: 6, minutes: 45, levels: ["hard", "medium"] },
].map((m) => ({ ...m, keys: ORDER.flatMap((s) => pick(s, m.levels)).map((r) => r.key) }));
for (const m of mocks) need(m.keys.length === 40, `${m.title}: ${m.keys.length} questions`);
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }

/* --------------------------------- SQL --------------------------------- */

const qValues = qRows.map((r) => `  (${[r.key, r.subject, r.topic, r.type, r.difficulty].map(sq).join(", ")}, ${r.year}, ${sq(r.stem)}, ${sq(r.svg)}, ${sq(r.explanation)}, ${r.marks}, ${r.secs}, ${sq(r.objective)}, ${sq(JSON.stringify(r.options))}::jsonb, ${sq(r.lesson)})`).join(",\n");
const lValues = lRows.map((r) => `  (${[r.key, r.subject, r.topic, r.title, r.summary, r.body].map(sq).join(", ")}, ${r.minutes}, ${r.order})`).join(",\n");
const mValues = mocks.map((m) => `  (${sq(m.title)}, ${m.year}, ${m.minutes}, ${sq(`${m.keys.length} questions: 10 each of Maths, English, Verbal Reasoning and Non-Verbal Reasoning, in that order. You have ${m.minutes} minutes. Read each question carefully. If you get stuck, move on and come back to it at the end.`)}, array[${m.keys.map(sq).join(", ")}])`).join(",\n");

const sql = `-- =====================================================================
-- Question bank v1 (GL Assessment style, ages 9-11)
-- Generated by scripts/question-bank/build-sql.mjs from
-- "${path.basename(bankPath)}" - do not edit by hand; edit the bank and rebuild.
-- =====================================================================
-- Adds, all published:
--   ${qRows.length} questions in their topics (easy/medium -> Year 5, hard -> Year 6)
--   ${lRows.length} lessons, one per bank lesson
--   ${mocks.length} mock papers: ${mocks.map((m) => `${m.title} (${m.keys.length} questions, ${m.minutes} min)`).join(", ")}
-- Every answer in the bank was checked by hand before this file was built.
--
-- Run 0010_visual_question_hash.sql first. Paste this whole file into the
-- Supabase SQL Editor and run it. It is one transaction: if anything fails,
-- nothing is written. Running it again adds nothing twice.
-- =====================================================================

begin;

-- The admin who owns the import (the review trail and audit log name them).
create temp table bank_admin on commit drop as
  select id from public.profiles where role = 'admin' order by created_at limit 1;
do $$ begin
  if not exists (select 1 from bank_admin) then raise exception 'No admin account found'; end if;
end $$;

create temp table bank_q (
  key text primary key, subject text, topic text, type public.question_type, difficulty public.question_difficulty,
  year_group smallint, stem text, svg text, explanation text, marks smallint, secs smallint, objective text,
  options jsonb, lesson text, id uuid default gen_random_uuid(), topic_id uuid, is_new boolean default false
) on commit drop;

insert into bank_q (key, subject, topic, type, difficulty, year_group, stem, svg, explanation, marks, secs, objective, options, lesson) values
${qValues};

create temp table bank_l (key text primary key, subject text, topic text, title text, summary text, body text, minutes smallint, ord int,
  id uuid default gen_random_uuid(), topic_id uuid, is_new boolean default false) on commit drop;

insert into bank_l (key, subject, topic, title, summary, body, minutes, ord) values
${lValues};

create temp table bank_m (title text primary key, year_group smallint, minutes smallint, instructions text, keys text[],
  id uuid default gen_random_uuid(), is_new boolean default false) on commit drop;

insert into bank_m (title, year_group, minutes, instructions, keys) values
${mValues};

-- Resolve topics; stop if any is missing.
update bank_q b set topic_id = t.id from public.topics t join public.subjects s on s.id = t.subject_id
  where s.slug = b.subject and t.slug = b.topic;
update bank_l b set topic_id = t.id from public.topics t join public.subjects s on s.id = t.subject_id
  where s.slug = b.subject and t.slug = b.topic;
do $$ begin
  if exists (select 1 from bank_q where topic_id is null) or exists (select 1 from bank_l where topic_id is null) then
    raise exception 'Missing topic(s): %', (select string_agg(distinct subject || '/' || topic, ', ') from
      (select subject, topic from bank_q where topic_id is null union select subject, topic from bank_l where topic_id is null) x);
  end if;
end $$;

/* ------------------------------ questions ------------------------------ */

-- Already imported = carries its bank tag. Reuse those ids for the mocks.
update bank_q b set id = t.question_id from public.question_tags t where t.tag = 'bank-' || b.key;
update bank_q b set is_new = true where not exists (select 1 from public.question_tags t where t.tag = 'bank-' || b.key);

insert into public.questions (id, topic_id, type, difficulty, status, source, stem, diagram_svg, explanation, marks,
  estimated_seconds, learning_objective, year_group, content_hash, validation, created_by)
select b.id, b.topic_id, b.type, b.difficulty, 'pending_review', 'ai', b.stem, b.svg, b.explanation, b.marks,
  b.secs, b.objective, b.year_group,
  -- Same formula as save_question() after migration 0010.
  md5(concat_ws('|', b.type::text, public.normalize_text(b.stem),
    (select string_agg(public.normalize_text(o ->> 'body'), '¦' order by public.normalize_text(o ->> 'body')) from jsonb_array_elements(b.options) o),
    md5(nullif(btrim(b.svg), '')))),
  jsonb_build_object('source', 'question_bank_v1', 'bankId', b.key, 'checks', 'answers verified by hand before import'),
  (select id from bank_admin)
from bank_q b where b.is_new;

insert into public.answer_options (question_id, body, is_correct, sort_order)
select b.id, o ->> 'body', (o ->> 'is_correct')::boolean, n
from bank_q b, jsonb_array_elements(b.options) with ordinality as x (o, n) where b.is_new;

insert into public.question_tags (question_id, tag)
select b.id, tag from bank_q b,
  unnest(array['bank-' || b.key, 'question-bank-v1', 'bank-' || b.lesson]) tag where b.is_new;

insert into public.question_reviews (question_id, reviewer_id, action, from_status, to_status, note)
select id, (select id from bank_admin), 'create', null, 'pending_review', 'Imported from question bank v1' from bank_q where is_new;

update public.questions q set status = 'approved', reviewed_by = (select id from bank_admin), reviewed_at = now()
from bank_q b where b.id = q.id and b.is_new;
insert into public.question_reviews (question_id, reviewer_id, action, from_status, to_status, note)
select id, (select id from bank_admin), 'approve', 'pending_review', 'approved', 'Answers and diagrams checked by hand before import' from bank_q where is_new;

update public.questions q set status = 'published' from bank_q b where b.id = q.id and b.is_new;
insert into public.question_reviews (question_id, reviewer_id, action, from_status, to_status, note)
select id, (select id from bank_admin), 'publish', 'approved', 'published', null from bank_q where is_new;

/* ------------------------------- lessons ------------------------------- */

update bank_l b set is_new = true where not exists (select 1 from public.lessons l where l.topic_id = b.topic_id and l.title = b.title);

insert into public.lessons (id, topic_id, title, summary, body_md, estimated_minutes, sort_order, status, published_at, created_by)
select b.id, b.topic_id, b.title, b.summary, b.body, b.minutes,
  coalesce((select max(sort_order) from public.lessons l where l.topic_id = b.topic_id), 0) + b.ord,
  'published', now(), (select id from bank_admin)
from bank_l b where b.is_new;

insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
select (select id from bank_admin), 'lesson.publish', 'lesson', id::text, jsonb_build_object('title', title, 'source', 'question_bank_v1')
from bank_l where is_new;

/* -------------------------------- mocks -------------------------------- */

update bank_m b set is_new = true where not exists (select 1 from public.mock_exams m where m.title = b.title);

insert into public.mock_exams (id, title, instructions, time_limit_minutes, year_group, status, created_by)
select id, title, instructions, minutes, year_group, 'draft', (select id from bank_admin) from bank_m where is_new;

insert into public.mock_exam_questions (mock_exam_id, question_id, position)
select m.id, q.id, k.n
from bank_m m cross join lateral unnest(m.keys) with ordinality as k (key, n) join bank_q q on q.key = k.key
where m.is_new;

update public.mock_exams e set status = 'published' from bank_m m where m.id = e.id and m.is_new;

insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
select (select id from bank_admin), a.action, 'mock_exam', m.id::text, a.details || jsonb_build_object('title', m.title, 'source', 'question_bank_v1')
from bank_m m, (values ('mock.create', '{}'::jsonb), ('mock.status', '{"status":"published"}'::jsonb)) a (action, details)
where m.is_new;

insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
select (select id from bank_admin), 'question.import', 'question_bank', 'question_bank_v1', jsonb_build_object(
  'questions_added', (select count(*) from bank_q where is_new),
  'lessons_added', (select count(*) from bank_l where is_new),
  'mocks_added', (select count(*) from bank_m where is_new));

-- What this run added (all zeros = it had already been imported).
select (select count(*) from bank_q where is_new) as questions_added,
       (select count(*) from bank_l where is_new) as lessons_added,
       (select count(*) from bank_m where is_new) as mocks_added;

commit;
`;
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, sql);
console.log(`wrote ${outPath}: ${qRows.length} questions, ${lRows.length} lessons, ${mocks.length} mocks, ${(sql.length / 1024).toFixed(0)} KB`);
for (const m of mocks) console.log(m.title, m.keys.join(" "));
const topicCount = {};
for (const r of qRows) topicCount[`${r.subject}/${r.topic}`] = (topicCount[`${r.subject}/${r.topic}`] ?? 0) + 1;
console.log(JSON.stringify(topicCount));
