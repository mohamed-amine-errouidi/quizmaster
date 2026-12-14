begin;

create function quizmaster_private.finish_attempt(a public.exam_attempts, e public.exams, reason text, at_time timestamptz)
returns public.exam_attempts language plpgsql set search_path = '' as $$
declare
  question jsonb;
  response public.student_answers;
  total integer := 0;
  score integer := 0;
  maximum integer := 0;
  correct integer := 0;
  streak integer := 0;
begin
  if a.submitted_at is not null then return a; end if;
  for question in select value from jsonb_array_elements(e.snapshot) loop
    total := total + 1;
    select * into response from public.student_answers
    where attempt_id = a.id and question_id = (question ->> 'id')::uuid;
    if response.choice = (question ->> 'bonneReponse')::integer then
      correct := correct + 1;
      streak := streak + 1;
      score := score + e.points_per_correct;
      if e.mode = 'challenge' then
        score := score + response.remaining_ms / 100 + case when streak % 3 = 0 then 50 else 0 end;
      end if;
    else
      streak := 0;
      if e.mode = 'chrono-global' and response.choice is not null then
        score := score - e.points_per_correct;
      end if;
    end if;
  end loop;
  if e.mode = 'global-historique' and reason = 'timeout' then score := greatest(0, score - 1); end if;
  maximum := total * e.points_per_correct;
  if e.mode = 'challenge' then maximum := maximum + total * 100 + total / 3 * 50; end if;
  update public.exam_attempts set submitted_at = at_time, reason = finish_attempt.reason
    where id = a.id returning * into a;
  insert into public.results (attempt_id, score, max_score, correct_count, question_count, passed)
  values (a.id, score, maximum, correct, total, score::bigint * 100 >= e.pass_percent::bigint * maximum);
  return a;
end;
$$;

create function quizmaster_private.question_seconds(mode text) returns integer
language sql immutable set search_path = '' as $$
  select case mode when 'challenge' then 10 when 'classique' then 15 when 'global-historique' then 15 when 'survie' then 15 end
$$;

create function quizmaster_private.advance_attempt(a public.exam_attempts, e public.exams, at_time timestamptz)
returns public.exam_attempts language plpgsql set search_path = '' as $$
declare
  seconds integer := quizmaster_private.question_seconds(e.mode);
  next_at timestamptz;
  misses integer;
  total integer := jsonb_array_length(e.snapshot);
begin
  if a.submitted_at is not null then return a; end if;
  if e.mode = 'survie' then
    select count(*) into misses from public.student_answers s
    join jsonb_array_elements(e.snapshot) q on (q ->> 'id')::uuid = s.question_id
    where s.attempt_id = a.id and s.choice is distinct from (q ->> 'bonneReponse')::integer;
    if misses >= 3 then return quizmaster_private.finish_attempt(a, e, 'complete', at_time); end if;
  end if;
  if e.mode not in ('examen', 'chrono-global') and a.question_index >= total then
    return quizmaster_private.finish_attempt(a, e, 'complete', at_time);
  end if;
  if seconds is not null then
    next_at := a.question_started_at + make_interval(secs => seconds);
    while next_at < a.deadline and next_at <= at_time loop
      insert into public.student_answers (attempt_id, question_id, choice)
        values (a.id, (e.snapshot -> a.question_index ->> 'id')::uuid, null);
      a.question_index := a.question_index + 1;
      a.question_started_at := next_at;
      misses := misses + 1;
      if a.question_index = total or (e.mode = 'survie' and misses >= 3) then
        update public.exam_attempts set question_index = a.question_index, question_started_at = a.question_started_at where id = a.id;
        return quizmaster_private.finish_attempt(a, e, 'complete', next_at);
      end if;
      next_at := next_at + make_interval(secs => seconds);
    end loop;
    update public.exam_attempts
      set question_index = a.question_index, question_started_at = a.question_started_at
      where id = a.id and question_index <> a.question_index;
  end if;
  if at_time >= a.deadline then return quizmaster_private.finish_attempt(a, e, 'timeout', a.deadline); end if;
  return a;
end;
$$;

create function quizmaster_private.attempt_state(a public.exam_attempts, e public.exams) returns jsonb
language sql stable set search_path = '' as $$
  select quizmaster_private.exam_summary(e) || jsonb_build_object(
    'attempt_id', a.id, 'deadline', a.deadline, 'server_now', clock_timestamp(),
    'submitted_at', a.submitted_at, 'reason', a.reason, 'current_index', a.question_index,
    'question_count', jsonb_array_length(e.snapshot),
    'question_deadline', a.question_started_at + make_interval(secs => quizmaster_private.question_seconds(e.mode)),
    'questions', coalesce((
      select jsonb_agg(value - 'bonneReponse' - 'explication' order by position)
      from jsonb_array_elements(e.snapshot) with ordinality q(value, position)
      where a.submitted_at is null and (e.mode in ('examen', 'chrono-global') or position = a.question_index + 1)
    ), '[]'),
    'answers', coalesce((select jsonb_object_agg(question_id, choice) from public.student_answers where attempt_id = a.id), '{}'),
    'violations', (select count(*) from public.exam_violations where attempt_id = a.id),
    'result', (select to_jsonb(r) from public.results r where r.attempt_id = a.id)
  )
$$;

create function public.qm_exam_state(target uuid, start_attempt boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := quizmaster_private.require_role('student');
  e public.exams;
  a public.exam_attempts;
  at_time timestamptz;
begin
  select * into e from public.exams where id = target for share;
  if not found then raise exception 'exam_unavailable'; end if;
  select * into a from public.exam_attempts where exam_id = target and student_id = caller for update;
  if found then
    a := quizmaster_private.advance_attempt(a, e, clock_timestamp());
    return quizmaster_private.attempt_state(a, e);
  end if;
  at_time := clock_timestamp();
  if not e.published or e.ends_at <= at_time or (e.access_code is not null and not exists (
    select 1 from quizmaster_private.exam_access where exam_id = target and student_id = caller
  )) then raise exception 'exam_unavailable'; end if;
  if not start_attempt then return quizmaster_private.exam_summary(e); end if;
  if at_time < e.starts_at then raise exception 'exam_not_started'; end if;
  insert into public.exam_attempts (exam_id, student_id, started_at, deadline, question_started_at)
    values (target, caller, at_time, least(e.ends_at, at_time + make_interval(secs => e.duration_seconds)), at_time)
    on conflict (exam_id, student_id) do nothing;
  select * into a from public.exam_attempts where exam_id = target and student_id = caller for update;
  a := quizmaster_private.advance_attempt(a, e, clock_timestamp());
  return quizmaster_private.attempt_state(a, e);
end;
$$;

create function public.qm_attempt_action(target uuid, action text, question uuid default null,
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
    if not exists (select 1 from public.exam_violations v where v.attempt_id = a.id
      and v.created_at > at_time - interval '1200 milliseconds') then
      insert into public.exam_violations (attempt_id, event_id, kind, created_at)
        values (a.id, event_id, kind, at_time) on conflict do nothing;
    end if;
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

create function quizmaster_private.finalize_due(exam_owner uuid default null, pupil uuid default null) returns integer
language plpgsql set search_path = '' as $$
declare a public.exam_attempts; e public.exams; processed integer := 0;
begin
  for a in select a1.* from public.exam_attempts a1 join public.exams e1 on e1.id = a1.exam_id
    where a1.submitted_at is null and a1.deadline <= statement_timestamp()
      and (exam_owner is null or e1.owner_id = exam_owner) and (pupil is null or a1.student_id = pupil)
    order by a1.deadline limit 500 for update of a1 skip locked
  loop
    select * into e from public.exams where id = a.exam_id;
    perform quizmaster_private.advance_attempt(a, e, clock_timestamp());
    processed := processed + 1;
  end loop;
  return processed;
end;
$$;

create function public.qm_student_results() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare caller uuid := quizmaster_private.require_role('student');
begin
  perform quizmaster_private.finalize_due(null, caller);
  return coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object(
    'title', e.title, 'mode', e.mode, 'submitted_at', a.submitted_at, 'reason', a.reason,
    'corrections_available', e.release_corrections and e.ends_at <= statement_timestamp()
  ) order by a.submitted_at desc)
  from public.results r join public.exam_attempts a on a.id = r.attempt_id
  join public.exams e on e.id = a.exam_id where a.student_id = caller), '[]');
end;
$$;

create function public.qm_corrections(target uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare caller uuid := quizmaster_private.require_role('student');
begin
  return (select jsonb_agg(q.value || jsonb_build_object('choice', s.choice) order by q.position)
    from public.exam_attempts a join public.exams e on e.id = a.exam_id
    cross join lateral jsonb_array_elements(e.snapshot) with ordinality q(value, position)
    left join public.student_answers s on s.attempt_id = a.id and s.question_id = (q.value->>'id')::uuid
    where a.id = target and a.student_id = caller and a.submitted_at is not null
      and e.release_corrections and e.ends_at <= statement_timestamp());
end;
$$;

create function public.qm_professor_report() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare caller uuid := quizmaster_private.require_role('professor');
begin
  perform quizmaster_private.finalize_due(caller);
  return coalesce((select jsonb_agg(jsonb_build_object(
    'attempt_id', a.id, 'exam_id', e.id, 'title', e.title, 'mode', e.mode, 'student_id', p.id, 'student', p.display_name,
    'started_at', a.started_at, 'submitted_at', a.submitted_at, 'reason', a.reason, 'result', to_jsonb(r),
    'violations', coalesce((select jsonb_agg(jsonb_build_object('kind', v.kind, 'created_at', v.created_at)
      order by v.created_at) from public.exam_violations v where v.attempt_id = a.id), '[]')
  ) order by a.started_at desc)
  from public.exam_attempts a join public.exams e on e.id = a.exam_id join public.profiles p on p.id = a.student_id
  left join public.results r on r.attempt_id = a.id where e.owner_id = caller), '[]');
end;
$$;

revoke all on all functions in schema quizmaster_private from public, anon, authenticated;
do $$
declare signature text;
begin
  foreach signature in array array[
    'qm_exam_state(uuid,boolean)', 'qm_attempt_action(uuid,text,uuid,integer,uuid,text)',
    'qm_student_results()', 'qm_corrections(uuid)', 'qm_professor_report()'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', signature);
    execute format('grant execute on function public.%s to authenticated', signature);
  end loop;
end;
$$;
commit;
