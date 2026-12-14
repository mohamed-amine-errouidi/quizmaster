\set ON_ERROR_STOP on
begin;

-- Temporary fixtures. Run against an isolated local or QA database.
insert into auth.users (id, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-4000-8000-000000000011', now(), '{"display_name":"QA owner"}'),
  ('00000000-0000-4000-8000-000000000012', now(), '{"display_name":"QA other professor"}'),
  ('00000000-0000-4000-8000-000000000013', now(), '{"display_name":"QA first student","role":"professor"}'),
  ('00000000-0000-4000-8000-000000000014', now(), '{"display_name":"QA second student"}');
update public.profiles set role = 'professor' where id in (
  '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000012'
);

do $$
begin
  assert not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and left(p.proname, 3) = 'qm_'
      and has_function_privilege('anon', p.oid, 'execute')
  ), 'All QuizMaster RPCs reject the anonymous role';
  assert not has_schema_privilege('authenticated', 'quizmaster_private', 'usage');
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000011', true);
do $$
declare quiz uuid; exam uuid;
begin
  quiz := public.qm_save_quiz(null, jsonb_build_object('titre','QA publication','categorie','QA','difficulte','facile',
    'questions', (select jsonb_agg(jsonb_build_object('enonce','Question ' || n,
      'choix',jsonb_build_array('A','B','C','D'),'bonneReponse',0)) from generate_series(1,5) n)));
  exam := public.qm_save_exam(null, quiz, 'QA window', 'chrono-global', now() - interval '1 minute',
    now() + interval '5 minutes', 120, 4, 20, 3, false);
  perform set_config('qa.quiz', quiz::text, true);
  perform set_config('qa.exam', exam::text, true);
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000013', true);
do $$
begin
  assert (select role from public.profiles) = 'student';
  assert not exists (
    select 1 from jsonb_array_elements(public.qm_student_exams()) e where e->>'id' = current_setting('qa.exam')
  );
  begin
    perform public.qm_exam_state(current_setting('qa.exam')::uuid, true);
    raise exception 'Draft accepted a student attempt';
  exception when raise_exception then
    assert sqlerrm = 'exam_unavailable';
  end;
  begin
    perform public.qm_publish_exam(current_setting('qa.exam')::uuid, true);
    raise exception 'Student published an exam';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000012', true);
do $$
begin
  begin
    perform public.qm_publish_exam(current_setting('qa.exam')::uuid, true);
    raise exception 'The other professor published this exam';
  exception when raise_exception then
    assert sqlerrm = 'exam_unavailable';
  end;
  assert not exists (
    select 1 from jsonb_array_elements(public.qm_professor_exams()) e where e->>'id' = current_setting('qa.exam')
  );
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000011', true);
select public.qm_publish_exam(current_setting('qa.exam')::uuid, true);
do $$
begin
  begin
    perform public.qm_release_corrections(current_setting('qa.exam')::uuid, true);
    raise exception 'Correction was released before closing';
  exception when raise_exception then
    assert sqlerrm = 'exam_unavailable';
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000013', true);
do $$
declare s jsonb; attempt uuid;
begin
  s := public.qm_exam_state(current_setting('qa.exam')::uuid, true);
  attempt := (s->>'attempt_id')::uuid;
  perform public.qm_attempt_action(attempt, 'answer', (s->'questions'->0->>'id')::uuid, 1);
  perform set_config('qa.attempt', attempt::text, true);
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000011', true);
select public.qm_publish_exam(current_setting('qa.exam')::uuid, false);
do $$
begin
  begin
    perform public.qm_save_exam(current_setting('qa.exam')::uuid, current_setting('qa.quiz')::uuid,
      'QA modified after start', 'examen', now() - interval '10 minutes', now() + interval '5 minutes',
      120, 9, 20, 3, false);
    raise exception 'An unpublished exam with an existing attempt was edited';
  exception when raise_exception then
    assert sqlerrm = 'exam_locked';
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000014', true);
do $$
begin
  begin
    perform public.qm_exam_state(current_setting('qa.exam')::uuid, true);
    raise exception 'Unpublished exam accepted a new student';
  exception when raise_exception then
    assert sqlerrm = 'exam_unavailable';
  end;
  assert public.qm_corrections(current_setting('qa.attempt')::uuid) is null;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000013', true);
do $$
declare s jsonb;
begin
  s := public.qm_exam_state(current_setting('qa.exam')::uuid);
  assert s->>'attempt_id' = current_setting('qa.attempt');
  s := public.qm_attempt_action(current_setting('qa.attempt')::uuid, 'submit');
  assert (s->'result'->>'score')::integer = -4, 'Chrono global applies the configured negative penalty';
  assert (s->'result'->>'max_score')::integer = 20;
  assert (s->'result'->>'passed')::boolean is false;
  assert public.qm_corrections(current_setting('qa.attempt')::uuid) is null;
end;
$$;

rollback;
