-- =====================================================================
-- 0010: duplicate check counts the diagram
-- =====================================================================
-- A question's content_hash blocks exact duplicates in a topic. Until now it
-- covered type + stem + options + answers, so two visual questions with the
-- same wording ("Which figure is the odd one out?") and the same option
-- letters A-E counted as duplicates even when their drawings differed.
-- The hash now also includes an md5 of diagram_svg. Questions without a
-- diagram hash exactly as before (concat_ws skips the null), so no stored
-- hash needs to change. Run this before supabase/content/question_bank_v1.sql.
-- =====================================================================

begin;

create or replace function public.save_question(p jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id       uuid := nullif(p ->> 'id', '')::uuid;
  v_old      public.question_status;
  v_new      public.question_status;
  v_type     public.question_type := (p ->> 'type')::public.question_type;
  v_answers  text[];
  v_options  jsonb := coalesce(p -> 'options', '[]'::jsonb);
  v_hash     text;
  opt        jsonb;
  i          int := 0;
begin
  if not public.is_admin() then
    raise exception 'Only admins can edit questions' using errcode = '42501';
  end if;
  if jsonb_typeof(v_options) <> 'array' or jsonb_array_length(v_options) > 6 then
    raise exception 'A question has at most 6 options' using errcode = '22023';
  end if;

  select coalesce(array_agg(btrim(a)), '{}') into v_answers
  from jsonb_array_elements_text(coalesce(p -> 'accepted_answers', '[]'::jsonb)) a
  where btrim(a) <> '';

  -- Same type + wording + options + answers = the same question.
  select md5(concat_ws('|',
    v_type::text,
    public.normalize_text(p ->> 'stem'),
    (select string_agg(public.normalize_text(o ->> 'body'), '¦' order by public.normalize_text(o ->> 'body'))
       from jsonb_array_elements(v_options) o),
    (select string_agg(public.normalize_text(a), '¦' order by public.normalize_text(a)) from unnest(v_answers) a),
    -- The drawing too: visual questions often share wording and A-E options.
    md5(nullif(btrim(p ->> 'diagram_svg'), ''))
  )) into v_hash;

  if v_id is null then
    insert into public.questions (
      topic_id, subtopic_id, type, difficulty, status, source, stem, diagram_svg, accepted_answers,
      explanation, marks, estimated_seconds, learning_objective, year_group, content_hash,
      generation_job_id, validation, created_by
    ) values (
      (p ->> 'topic_id')::uuid, nullif(p ->> 'subtopic_id', '')::uuid, v_type,
      (p ->> 'difficulty')::public.question_difficulty,
      coalesce(nullif(p ->> 'status', '')::public.question_status, 'draft'),
      coalesce(nullif(p ->> 'source', '')::public.question_source, 'manual'),
      btrim(p ->> 'stem'), nullif(btrim(p ->> 'diagram_svg'), ''), v_answers,
      coalesce(btrim(p ->> 'explanation'), ''),
      coalesce((p ->> 'marks')::smallint, 1), coalesce((p ->> 'estimated_seconds')::smallint, 60),
      nullif(btrim(p ->> 'learning_objective'), ''), nullif(p ->> 'year_group', '')::smallint, v_hash,
      nullif(p ->> 'generation_job_id', '')::uuid, p -> 'validation', auth.uid()
    )
    returning id, status into v_id, v_new;
    v_old := null;
  else
    select status into v_old from public.questions where id = v_id for update;
    if not found then
      raise exception 'Question not found' using errcode = 'P0002';
    end if;
    update public.questions set
      topic_id = (p ->> 'topic_id')::uuid,
      subtopic_id = nullif(p ->> 'subtopic_id', '')::uuid,
      type = v_type,
      difficulty = (p ->> 'difficulty')::public.question_difficulty,
      stem = btrim(p ->> 'stem'),
      diagram_svg = nullif(btrim(p ->> 'diagram_svg'), ''),
      accepted_answers = v_answers,
      explanation = coalesce(btrim(p ->> 'explanation'), ''),
      marks = coalesce((p ->> 'marks')::smallint, 1),
      estimated_seconds = coalesce((p ->> 'estimated_seconds')::smallint, 60),
      learning_objective = nullif(btrim(p ->> 'learning_objective'), ''),
      year_group = nullif(p ->> 'year_group', '')::smallint,
      content_hash = v_hash,
      validation = coalesce(p -> 'validation', validation)
    where id = v_id
    returning status into v_new;
    delete from public.answer_options where question_id = v_id;
    delete from public.question_tags where question_id = v_id;
  end if;

  for opt in select * from jsonb_array_elements(v_options) loop
    i := i + 1;
    insert into public.answer_options (question_id, body, is_correct, sort_order)
    values (v_id, btrim(opt ->> 'body'), coalesce((opt ->> 'is_correct')::boolean, false), i);
  end loop;

  insert into public.question_tags (question_id, tag)
  select distinct v_id, lower(btrim(t))
  from jsonb_array_elements_text(coalesce(p -> 'tags', '[]'::jsonb)) t
  where btrim(t) <> '';

  insert into public.question_reviews (question_id, reviewer_id, action, from_status, to_status, note)
  values (v_id, auth.uid(), case when v_old is null then 'create' else 'edit' end, v_old, v_new,
          nullif(btrim(p ->> 'note'), ''));

  return v_id;
end;
$$;

commit;
