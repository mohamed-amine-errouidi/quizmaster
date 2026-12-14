begin;

create or replace function public.qm_attempt_action(target uuid, action text, question uuid default null,
  choice integer default null, event_id uuid default null, kind text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := quizmaster_private.require_role('student');
  a public.exam_attempts;
  e public.exams;
  at_time timestamptz;
  ms integer := 0;
  sequential boolean;
begin
  select * into a from public.exam_attempts where id = target and student_id = caller for update;
  if not found then raise exception 'attempt_missing' using errcode = '42501'; end if;
  select * into e from public.exams where id = a.exam_id;
  at_time := clock_timestamp();
  a := quizmaster_private.advance_attempt(a, e, at_time);
  if a.submitted_at is not null then return quizmaster_private.attempt_state(a, e); end if;
  if action = 'answer' then
    sequential := e.mode not in ('examen','chrono-global');
    if choice is null or choice not between 0 and 3 then raise exception 'invalid_answer'; end if;
    if sequential then
      -- A response for a previous question may have reached the server after its deadline.
      if question is distinct from (e.snapshot -> a.question_index ->> 'id')::uuid then
        return quizmaster_private.attempt_state(a, e);
      end if;
      if quizmaster_private.question_seconds(e.mode) is not null then
        ms := greatest(0, floor(extract(epoch from (a.question_started_at
          + make_interval(secs => quizmaster_private.question_seconds(e.mode)) - at_time)) * 1000)::integer);
      end if;
    elsif not exists (select 1 from jsonb_array_elements(e.snapshot) item where (item ->> 'id')::uuid = question) then
      raise exception 'invalid_answer';
    end if;
    insert into public.student_answers (attempt_id, question_id, choice, remaining_ms)
      values (a.id, question, choice, ms)
      on conflict on constraint student_answers_attempt_id_question_id_key do update set choice = excluded.choice;
    if sequential then
      update public.exam_attempts set question_index = a.question_index + 1, question_started_at = at_time
        where id = a.id returning * into a;
      a := quizmaster_private.advance_attempt(a, e, at_time);
    end if;
  elsif action = 'violation' and e.mode = 'examen' then
    -- Delivery can be delayed or repeated. Only the stable episode ID determines whether it was counted.
    if event_id is null or kind is null or kind not in ('hidden', 'fullscreen', 'blur') then
      raise exception 'invalid_action';
    end if;
    insert into public.exam_violations (attempt_id, event_id, kind, created_at)
      values (a.id, event_id, kind, at_time)
      on conflict on constraint exam_violations_attempt_id_event_id_key do nothing;
    if (select count(*) from public.exam_violations where attempt_id = a.id) >= e.max_violations then
      a := quizmaster_private.finish_attempt(a, e, 'violations', at_time);
    end if;
  elsif action = 'submit' then
    a := quizmaster_private.finish_attempt(a, e, 'manual', at_time);
  elsif action <> 'sync' or action is null then
    raise exception 'invalid_action';
  end if;
  return quizmaster_private.attempt_state(a, e);
end;
$$;

create or replace function public.qm_save_exam(target uuid, quiz uuid, title text, mode text, starts_at timestamptz,
  ends_at timestamptz, duration_seconds integer, points_per_correct integer, pass_percent integer,
  max_violations integer, require_code boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := quizmaster_private.require_role('professor');
  exam public.exams;
  questions jsonb;
  quiz_difficulty text;
  code text;
begin
  if ends_at <= clock_timestamp() then raise exception 'invalid_dates'; end if;
  select q.difficulty into quiz_difficulty from public.quizzes q
    where q.id = quiz and q.owner_id = caller for share;
  if not found then raise exception 'quiz_missing' using errcode = '42501'; end if;
  if target is not null then
    select * into exam from public.exams where id = target and owner_id = caller for update;
    if not found then raise exception 'exam_missing' using errcode = '42501'; end if;
    if exam.published or exists (select 1 from public.exam_attempts where exam_id = target) then
      raise exception 'exam_locked';
    end if;
  end if;
  questions := quizmaster_private.quiz_questions(quiz);
  if mode = 'survie' then
    with resolved as (
      select item, position, coalesce(item ->> 'niveau', quiz_difficulty) as level
      from jsonb_array_elements(questions) with ordinality as q(item, position)
    )
    select jsonb_agg(jsonb_set(item, '{niveau}', to_jsonb(level))
      order by case level when 'facile' then 1 when 'moyen' then 2 when 'difficile' then 3 end, position)
    into questions from resolved;
  end if;
  if require_code then code := coalesce(exam.access_code, upper(left(replace(gen_random_uuid()::text, '-', ''), 12))); end if;

  if target is null then
    insert into public.exams (quiz_id, owner_id, title, mode, starts_at, ends_at, duration_seconds,
      points_per_correct, pass_percent, max_violations, access_code, snapshot)
    values (quiz, caller, btrim(title), mode, starts_at, ends_at, duration_seconds,
      points_per_correct, pass_percent, max_violations, code, questions)
    returning id into target;
  else
    if exam.access_code is distinct from code then
      delete from quizmaster_private.exam_access where exam_id = target;
    end if;
    update public.exams e set quiz_id = quiz, title = btrim(qm_save_exam.title), mode = qm_save_exam.mode,
      starts_at = qm_save_exam.starts_at, ends_at = qm_save_exam.ends_at, duration_seconds = qm_save_exam.duration_seconds,
      points_per_correct = qm_save_exam.points_per_correct, pass_percent = qm_save_exam.pass_percent,
      max_violations = qm_save_exam.max_violations, access_code = code, snapshot = questions
    where e.id = target;
  end if;
  return target;
end;
$$;

commit;
