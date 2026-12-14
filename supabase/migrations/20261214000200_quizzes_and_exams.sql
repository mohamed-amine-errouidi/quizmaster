begin;

create function quizmaster_private.valid_text(value jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(case jsonb_typeof(value)
    when 'string' then char_length(btrim(value #>> '{}')) between 1 and 10000
    when 'object' then value - array['fr','en','ar'] = '{}'::jsonb and (
      select bool_and(coalesce(jsonb_typeof(value -> lang) = 'string'
        and char_length(btrim(value ->> lang)) between 1 and 10000, false))
      from unnest(array['fr','en','ar']) as lang
    )
    else false end, false)
$$;

create function quizmaster_private.quiz_questions(target uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id', q.id, 'enonce', q.prompt, 'choix', choices.labels, 'bonneReponse', choices.correct,
    'explication', q.explanation, 'langueEtudiee', q.studied_language, 'niveau', q.difficulty
  )) order by q.position), '[]')
  from public.questions q
  cross join lateral (
    select jsonb_agg(a.label order by a.position) labels,
      max(a.position) filter (where a.is_correct) correct
    from public.answers a where a.question_id = q.id
  ) choices where q.quiz_id = target
$$;

create function public.qm_quizzes() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare caller uuid := quizmaster_private.require_role('professor');
begin
  return coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id', q.id, 'titre', q.title, 'categorie', q.category, 'categoryId', q.category_key,
    'difficulte', q.difficulty, 'questions', quizmaster_private.quiz_questions(q.id)
  )) order by q.created_at desc) from public.quizzes q where q.owner_id = caller), '[]');
end;
$$;

create function public.qm_save_quiz(target uuid, payload jsonb, source_id text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := quizmaster_private.require_role('professor');
  quiz_id uuid;
  question_id uuid;
  item jsonb;
  label jsonb;
  question_pos integer := 0;
  choice_pos integer;
begin
  if not quizmaster_private.valid_text(payload -> 'titre')
    or not quizmaster_private.valid_text(payload -> 'categorie')
    or jsonb_typeof(payload -> 'questions') is distinct from 'array' then
    raise exception 'invalid_quiz';
  end if;
  if jsonb_array_length(payload -> 'questions') not between 5 and 200 then
    raise exception 'invalid_quiz';
  end if;

  if target is null then
    insert into public.quizzes (owner_id, title, category, category_key, difficulty, local_id)
    values (caller, payload -> 'titre', payload -> 'categorie', payload ->> 'categoryId', payload ->> 'difficulte', source_id)
    on conflict (owner_id, local_id) do nothing returning id into quiz_id;
    if quiz_id is null then
      return (select id from public.quizzes where owner_id = caller and local_id = source_id);
    end if;
  else
    update public.quizzes set title = payload -> 'titre', category = payload -> 'categorie',
      category_key = payload ->> 'categoryId', difficulty = payload ->> 'difficulte'
    where id = target and owner_id = caller returning id into quiz_id;
    if not found then raise exception 'quiz_missing' using errcode = '42501'; end if;
    delete from public.questions q where q.quiz_id = target;
  end if;

  for item in select value from jsonb_array_elements(payload -> 'questions') loop
    if not quizmaster_private.valid_text(item -> 'enonce')
      or (item ? 'explication' and not quizmaster_private.valid_text(item -> 'explication'))
      or jsonb_typeof(item -> 'choix') is distinct from 'array'
      or jsonb_typeof(item -> 'bonneReponse') is distinct from 'number'
      or coalesce((item ->> 'bonneReponse') !~ '^[0-3]$', true) then
      raise exception 'invalid_quiz';
    end if;
    if jsonb_array_length(item -> 'choix') <> 4 then raise exception 'invalid_quiz'; end if;
    insert into public.questions (quiz_id, position, prompt, explanation, studied_language, difficulty)
    values (quiz_id, question_pos, item -> 'enonce', item -> 'explication', item ->> 'langueEtudiee', item ->> 'niveau')
    returning id into question_id;
    choice_pos := 0;
    for label in select value from jsonb_array_elements(item -> 'choix') loop
      if not quizmaster_private.valid_text(label) then raise exception 'invalid_quiz'; end if;
      insert into public.answers (question_id, position, label, is_correct)
      values (question_id, choice_pos, label, choice_pos = (item ->> 'bonneReponse')::integer);
      choice_pos := choice_pos + 1;
    end loop;
    question_pos := question_pos + 1;
  end loop;
  return quiz_id;
end;
$$;

create function public.qm_delete_quiz(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare caller uuid := quizmaster_private.require_role('professor');
begin
  delete from public.quizzes where id = target and owner_id = caller;
  if not found then raise exception 'quiz_missing' using errcode = '42501'; end if;
end;
$$;

create table quizmaster_private.exam_access (
  student_id uuid not null references public.profiles(id) on delete cascade,
  exam_id uuid not null references public.exams(id) on delete cascade,
  primary key (student_id, exam_id)
);
alter table quizmaster_private.exam_access enable row level security;

create function public.qm_save_exam(target uuid, quiz uuid, title text, mode text, starts_at timestamptz,
  ends_at timestamptz, duration_seconds integer, points_per_correct integer, pass_percent integer,
  max_violations integer, require_code boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := quizmaster_private.require_role('professor');
  exam public.exams;
  questions jsonb;
  code text;
begin
  if ends_at <= clock_timestamp() then raise exception 'invalid_dates'; end if;
  perform 1 from public.quizzes where id = quiz and owner_id = caller for share;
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
    select jsonb_agg(item order by case item->>'niveau' when 'facile' then 1 when 'moyen' then 2 else 3 end, position)
    into questions from jsonb_array_elements(questions) with ordinality as q(item, position);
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

create function public.qm_publish_exam(target uuid, publish boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare caller uuid := quizmaster_private.require_role('professor');
begin
  update public.exams set published = publish
  where id = target and owner_id = caller and (not publish or ends_at > clock_timestamp());
  if not found then raise exception 'exam_unavailable'; end if;
end;
$$;

create function public.qm_release_corrections(target uuid, release boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare caller uuid := quizmaster_private.require_role('professor');
begin
  update public.exams set release_corrections = release
  where id = target and owner_id = caller and ends_at <= clock_timestamp();
  if not found then raise exception 'exam_unavailable'; end if;
end;
$$;

create function quizmaster_private.exam_summary(e public.exams) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'title', e.title, 'mode', e.mode,
    'starts_at', e.starts_at, 'ends_at', e.ends_at, 'duration_seconds', e.duration_seconds,
    'max_violations', e.max_violations, 'points_per_correct', e.points_per_correct,
    'pass_percent', e.pass_percent, 'server_now', statement_timestamp())
$$;

create function public.qm_professor_exams() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare caller uuid := quizmaster_private.require_role('professor');
begin
  return coalesce((select jsonb_agg(quizmaster_private.exam_summary(e) || jsonb_build_object(
    'quiz_id', e.quiz_id, 'published', e.published, 'release_corrections', e.release_corrections,
    'access_code', e.access_code, 'has_attempts', exists (select 1 from public.exam_attempts a where a.exam_id = e.id)
  ) order by e.starts_at desc) from public.exams e where e.owner_id = caller), '[]');
end;
$$;

create function public.qm_student_exams() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare caller uuid := quizmaster_private.require_role('student');
begin
  return coalesce((select jsonb_agg(quizmaster_private.exam_summary(e) || jsonb_build_object(
    'attempt_id', a.id, 'submitted_at', a.submitted_at
  ) order by e.starts_at)
  from public.exams e left join public.exam_attempts a on a.exam_id = e.id and a.student_id = caller
  where a.id is not null or (e.published and e.ends_at > statement_timestamp() and
    (e.access_code is null or exists (select 1 from quizmaster_private.exam_access x
      where x.exam_id = e.id and x.student_id = caller)))), '[]');
end;
$$;

create function public.qm_join_exam(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := quizmaster_private.require_role('student');
  target uuid;
begin
  select id into target from public.exams
  where access_code = upper(btrim(code)) and published and ends_at > clock_timestamp() for share;
  if not found then raise exception 'exam_unavailable'; end if;
  insert into quizmaster_private.exam_access(student_id, exam_id) values (caller, target) on conflict do nothing;
  return target;
end;
$$;

revoke all on all functions in schema quizmaster_private from public, anon, authenticated;
do $$
declare signature text;
begin
  foreach signature in array array[
    'qm_quizzes()', 'qm_save_quiz(uuid,jsonb,text)', 'qm_delete_quiz(uuid)',
    'qm_save_exam(uuid,uuid,text,text,timestamptz,timestamptz,integer,integer,integer,integer,boolean)',
    'qm_publish_exam(uuid,boolean)', 'qm_release_corrections(uuid,boolean)', 'qm_professor_exams()',
    'qm_student_exams()', 'qm_join_exam(text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', signature);
    execute format('grant execute on function public.%s to authenticated', signature);
  end loop;
end;
$$;
commit;
