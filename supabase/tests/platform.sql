\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-4000-8000-000000000001', now(), '{"display_name":"Professor"}'),
  ('00000000-0000-4000-8000-000000000002', now(), '{"display_name":"Student","role":"professor"}'),
  ('00000000-0000-4000-8000-000000000003', now(), '{"display_name":"Another student"}'),
  ('00000000-0000-4000-8000-000000000004', now(), '{"display_name":"Another professor"}'),
  ('00000000-0000-4000-8000-000000000005', null, '{"display_name":"Unverified"}');
update public.profiles set role = 'professor' where id in (
  '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000004'
);

do $$
begin
  assert not has_function_privilege('anon', 'public.qm_student_exams()', 'execute');
  assert not has_table_privilege('authenticated', 'public.profiles', 'update');
  assert not has_table_privilege('authenticated', 'public.answers', 'select');
  assert not has_table_privilege('authenticated', 'public.exams', 'select');
  assert not has_table_privilege('authenticated', 'public.student_answers', 'update');
  assert not has_table_privilege('authenticated', 'public.results', 'update');
  assert not has_table_privilege('authenticated', 'public.exam_violations', 'delete');
  assert (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relrowsecurity and c.relname in
    ('profiles','quizzes','questions','answers','exams','exam_attempts','student_answers','results','exam_violations')) = 9;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000005', true);
do $$
begin
  begin
    perform public.qm_student_exams();
    raise exception 'Unverified account was accepted';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
do $$
declare
  quiz uuid;
  exam uuid;
  code text;
  title jsonb;
  payload jsonb;
  challenge uuid;
  future uuid;
begin
  payload := jsonb_build_object('titre', 'Platform test', 'categorie', 'Tests', 'difficulte', 'facile',
    'questions', (select jsonb_agg(jsonb_build_object('enonce', 'Question ' || n,
      'choix', jsonb_build_array('A','B','C','D'), 'bonneReponse', 0, 'explication', 'Secret explanation'))
      from generate_series(1, 5) n));
  quiz := public.qm_save_quiz(null, payload, 'test:import');
  assert public.qm_save_quiz(null, payload, 'test:import') = quiz;
  assert jsonb_array_length(public.qm_quizzes()) = 1;

  exam := public.qm_save_exam(null, quiz, 'Secure exam', 'examen', now() - interval '1 minute', now() + interval '5 minutes',
    120, 4, 20, 3, true);
  perform public.qm_save_exam(exam, quiz, 'Secure exam edited', 'examen', now() - interval '1 minute', now() + interval '5 minutes',
    120, 4, 20, 3, true);
  perform public.qm_publish_exam(exam, true);
  code := public.qm_professor_exams() -> 0 ->> 'access_code';
  assert char_length(code) = 12;

  challenge := public.qm_save_exam(null, quiz, 'Challenge', 'challenge', now() - interval '1 minute', now() + interval '3 minutes',
    60, 100, 50, 3, false);
  perform public.qm_publish_exam(challenge, true);
  future := public.qm_save_exam(null, quiz, 'Upcoming', 'examen', now() + interval '1 minute', now() + interval '5 minutes',
    60, 1, 50, 3, false);
  perform public.qm_publish_exam(future, true);

  perform public.qm_save_quiz(quiz, jsonb_set(payload, '{questions,0,bonneReponse}', '1'));
  title := public.qm_quizzes() -> 0 -> 'titre';
  assert title = '"Platform test"'::jsonb;
  perform set_config('test.quiz', quiz::text, true);
  perform set_config('test.exam', exam::text, true);
  perform set_config('test.code', code, true);
  perform set_config('test.challenge', challenge::text, true);
  perform set_config('test.future', future::text, true);
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000004', true);
do $$
begin
  assert jsonb_array_length(public.qm_quizzes()) = 0;
  assert jsonb_array_length(public.qm_professor_exams()) = 0;
  begin
    perform public.qm_delete_quiz(current_setting('test.quiz')::uuid);
    raise exception 'Other professor removed a quiz';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
declare
  exam uuid := current_setting('test.exam')::uuid;
  state jsonb;
  attempt uuid;
  question uuid;
  first_event uuid := gen_random_uuid();
begin
  assert (select role from public.profiles) = 'student';
  assert (select count(*) from public.profiles) = 1;
  assert (select count(*) from jsonb_array_elements(public.qm_student_exams()) item
    where item ->> 'id' in (current_setting('test.challenge'), current_setting('test.future'))) = 2;
  assert not exists (select 1 from jsonb_array_elements(public.qm_student_exams()) item
    where item ->> 'id' = exam::text);
  begin
    perform public.qm_quizzes();
    raise exception 'Student accessed quiz administration';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.qm_exam_state(exam, true);
    raise exception 'Code required';
  exception when raise_exception then
    assert sqlerrm = 'exam_unavailable';
  end;
  begin
    perform public.qm_exam_state(current_setting('test.future')::uuid, true);
    raise exception 'Assessment started too early';
  exception when raise_exception then
    assert sqlerrm = 'exam_not_started';
  end;
  assert public.qm_join_exam(lower(current_setting('test.code'))) = exam;
  state := public.qm_exam_state(exam, true);
  assert (state ->> 'deadline')::timestamptz <= now() + interval '121 seconds';
  assert jsonb_array_length(state -> 'questions') = 5;
  assert not ((state -> 'questions' -> 0) ? 'bonneReponse');
  assert not ((state -> 'questions' -> 0) ? 'explication');
  attempt := (state ->> 'attempt_id')::uuid;
  question := (state -> 'questions' -> 0 ->> 'id')::uuid;
  perform public.qm_attempt_action(attempt, 'answer', question, 1);
  state := public.qm_attempt_action(attempt, 'answer', question, 0);
  assert state -> 'answers' ->> question::text = '0';
  state := public.qm_exam_state(exam);
  assert state ->> 'attempt_id' = attempt::text;
  assert state -> 'answers' ->> question::text = '0';
  assert public.qm_corrections(attempt) is null;
  state := public.qm_attempt_action(attempt, 'violation', event_id => first_event, kind => 'hidden');
  assert state ->> 'violations' = '1';
  state := public.qm_attempt_action(attempt, 'violation', event_id => first_event, kind => 'blur');
  assert state ->> 'violations' = '1';
  perform set_config('test.attempt', attempt::text, true);
  perform set_config('test.question', question::text, true);
  perform set_config('test.first_event', first_event::text, true);
end;
$$;

do $$
declare target uuid := current_setting('test.attempt')::uuid; state jsonb;
begin
  state := public.qm_attempt_action(target, 'violation', event_id => current_setting('test.first_event')::uuid, kind => 'hidden');
  assert state ->> 'violations' = '1';
  state := public.qm_attempt_action(target, 'violation', event_id => gen_random_uuid(), kind => 'fullscreen');
  assert state ->> 'violations' = '2';
  assert state ->> 'submitted_at' is null;
end;
$$;

do $$
declare
  target uuid := current_setting('test.attempt')::uuid;
  exam uuid := current_setting('test.challenge')::uuid;
  state jsonb;
  submitted jsonb;
begin
  state := public.qm_attempt_action(target, 'violation', event_id => gen_random_uuid(), kind => 'blur');
  assert state ->> 'violations' = '3';
  assert state ->> 'reason' = 'violations';
  assert state -> 'result' = 'null'::jsonb;
  submitted := public.qm_attempt_action(target, 'submit');
  assert state -> 'result' = submitted -> 'result';
  state := public.qm_attempt_action(target, 'answer', current_setting('test.question')::uuid, 2);
  assert state -> 'answers' ->> current_setting('test.question') = '0';
  assert public.qm_corrections(target) is null;

  state := public.qm_exam_state(exam, true);
  assert jsonb_array_length(state -> 'questions') = 1;
  assert state ->> 'question_deadline' is not null;
  target := (state ->> 'attempt_id')::uuid;
  state := public.qm_attempt_action(target, 'answer', (state -> 'questions' -> 0 ->> 'id')::uuid, 1);
  assert state ->> 'current_index' = '1';
  assert state ->> 'violations' = '0';
  begin
    perform public.qm_attempt_action(target, 'violation', event_id => gen_random_uuid(), kind => 'hidden');
    raise exception 'Violation was accepted outside exam mode';
  exception when raise_exception then
    assert sqlerrm = 'invalid_action';
  end;
  perform set_config('test.timeout_attempt', target::text, true);
end;
$$;

reset role;
update public.exam_attempts
set started_at = clock_timestamp() - interval '4 seconds', deadline = clock_timestamp() - interval '1 second',
    question_started_at = clock_timestamp() - interval '4 seconds'
where id = current_setting('test.timeout_attempt')::uuid;
do $$
begin
  assert (select r.score = 4 and r.passed from public.results r
    where r.attempt_id = current_setting('test.attempt')::uuid);
  assert quizmaster_private.finalize_due(pupil => '00000000-0000-4000-8000-000000000002') = 1;
  assert quizmaster_private.finalize_due(pupil => '00000000-0000-4000-8000-000000000002') = 0;
  assert (select reason from public.exam_attempts where id = current_setting('test.timeout_attempt')::uuid) = 'timeout';
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', true);
do $$
begin
  assert jsonb_array_length(public.qm_student_results()) = 0;
  assert public.qm_corrections(current_setting('test.attempt')::uuid) is null;
  begin
    perform public.qm_attempt_action(current_setting('test.attempt')::uuid, 'sync');
    raise exception 'Other student accessed attempt';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
update public.exams set starts_at = now() - interval '10 minutes', ends_at = now() - interval '1 minute'
where id = current_setting('test.exam')::uuid;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
do $$
begin
  perform public.qm_release_corrections(current_setting('test.exam')::uuid, true);
  assert jsonb_array_length(public.qm_professor_report()) = 2;
end;
$$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
declare receipt jsonb;
begin
  assert jsonb_array_length(public.qm_student_results()) = 2;
  assert public.qm_corrections(current_setting('test.attempt')::uuid) -> 0 ->> 'bonneReponse' = '0';
  select value into strict receipt from jsonb_array_elements(public.qm_student_results())
  where value ->> 'attempt_id' = current_setting('test.attempt');
  assert receipt -> 'result' ->> 'score' = '4';
  assert public.qm_attempt_action(current_setting('test.attempt')::uuid, 'sync') -> 'result' = receipt -> 'result';
end;
$$;

rollback;
