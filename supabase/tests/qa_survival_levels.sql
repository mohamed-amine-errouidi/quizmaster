\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email_confirmed_at, raw_user_meta_data)
values ('00000000-0000-4000-8000-000000000031', now(), '{"display_name":"QA professor"}'),
       ('00000000-0000-4000-8000-000000000032', now(), '{"display_name":"QA student"}');
update public.profiles set role = 'professor' where id = '00000000-0000-4000-8000-000000000031';

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000031', true);
do $$
declare
  quiz uuid;
  survival uuid;
  classic uuid;
  violations uuid;
  payload jsonb := '{"titre":"Progression QA","categorie":"QA","difficulte":"facile","questions":[
    {"enonce":"Facile hérité A","choix":["A","B","C","D"],"bonneReponse":0},
    {"enonce":"Moyen explicite","choix":["A","B","C","D"],"bonneReponse":0,"niveau":"moyen"},
    {"enonce":"Facile explicite","choix":["A","B","C","D"],"bonneReponse":0,"niveau":"facile"},
    {"enonce":"Difficile explicite","choix":["A","B","C","D"],"bonneReponse":0,"niveau":"difficile"},
    {"enonce":"Facile hérité B","choix":["A","B","C","D"],"bonneReponse":0}
  ]}'::jsonb;
begin
  quiz := public.qm_save_quiz(null, payload);
  survival := public.qm_save_exam(null, quiz, 'Survie QA', 'survie', now() - interval '1 minute',
    now() + interval '5 minutes', 60, 1, 50, 3, false);
  classic := public.qm_save_exam(null, quiz, 'Classique QA', 'classique', now() - interval '1 minute',
    now() + interval '5 minutes', 60, 1, 50, 3, false);
  violations := public.qm_save_exam(null, quiz, 'Seuil QA', 'examen', now() - interval '1 minute',
    now() + interval '5 minutes', 60, 1, 50, 2, false);
  perform public.qm_publish_exam(violations, true);
  perform set_config('qa.survival', survival::text, true);
  perform set_config('qa.classic', classic::text, true);
  perform set_config('qa.violations', violations::text, true);
  perform set_config('qa.quiz', quiz::text, true);

  perform public.qm_save_quiz(quiz, jsonb_set(payload, '{difficulte}', '"moyen"'));
  -- Editing a draft rebuilds the snapshot using the current quiz difficulty.
  perform public.qm_save_exam(survival, quiz, 'Survie modifiée QA', 'survie', now() - interval '1 minute',
    now() + interval '5 minutes', 60, 1, 50, 3, false);
end;
$$;

reset role;
do $$
declare ordered_names text[]; effective_levels text[];
begin
  select array_agg(item ->> 'enonce' order by position), array_agg(item ->> 'niveau' order by position)
  into ordered_names, effective_levels
  from public.exams e cross join lateral jsonb_array_elements(e.snapshot) with ordinality q(item, position)
  where e.id = current_setting('qa.survival')::uuid;
  assert ordered_names = array['Facile explicite','Facile hérité A','Moyen explicite','Facile hérité B','Difficile explicite'];
  assert effective_levels = array['facile','moyen','moyen','moyen','difficile'];

  select array_agg(item ->> 'enonce' order by position), array_agg(item ->> 'niveau' order by position)
  into ordered_names, effective_levels
  from public.exams e cross join lateral jsonb_array_elements(e.snapshot) with ordinality q(item, position)
  where e.id = current_setting('qa.classic')::uuid;
  assert ordered_names = array['Facile hérité A','Moyen explicite','Facile explicite','Difficile explicite','Facile hérité B'];
  assert effective_levels is not distinct from array[null,'moyen','facile','difficile',null]::text[];
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000031', true);
do $$
declare survival uuid;
begin
  perform public.qm_save_quiz(current_setting('qa.quiz')::uuid, jsonb_build_object(
    'titre','Survie facile','categorie','QA','difficulte','facile','questions',
    (select jsonb_agg(jsonb_build_object('enonce','Question ' || n,
      'choix',jsonb_build_array('A','B','C','D'),'bonneReponse',0) ||
      case when n = 2 then '{"niveau":"moyen"}'::jsonb when n = 4 then '{"niveau":"difficile"}'::jsonb else '{}'::jsonb end
    order by n) from generate_series(1,5) n)));
  survival := public.qm_save_exam(null, current_setting('qa.quiz')::uuid, 'Survie facile', 'survie',
    now() - interval '1 minute', now() + interval '5 minutes', 60, 1, 50, 3, false);
  perform public.qm_publish_exam(survival, true);
  perform set_config('qa.published_survival', survival::text, true);
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000032', true);
do $$
declare
  state jsonb;
  attempt uuid;
  first_event uuid := gen_random_uuid();
  second_event uuid := gen_random_uuid();
  result jsonb;
  names text[] := array['Question 1','Question 3','Question 5','Question 2','Question 4'];
  levels text[] := array['facile','facile','facile','moyen','difficile'];
begin
  state := public.qm_exam_state(current_setting('qa.published_survival')::uuid, true);
  attempt := (state ->> 'attempt_id')::uuid;
  for i in 1..5 loop
    assert state -> 'questions' -> 0 ->> 'enonce' = names[i];
    assert state -> 'questions' -> 0 ->> 'niveau' = levels[i];
    state := public.qm_attempt_action(attempt, 'answer', (state -> 'questions' -> 0 ->> 'id')::uuid, 0);
  end loop;
  assert state ->> 'reason' = 'complete';

  state := public.qm_exam_state(current_setting('qa.violations')::uuid, true);
  attempt := (state ->> 'attempt_id')::uuid;
  state := public.qm_attempt_action(attempt, 'violation', event_id => first_event, kind => 'hidden');
  assert state ->> 'violations' = '1';
  state := public.qm_attempt_action(attempt, 'violation', event_id => first_event, kind => 'fullscreen');
  assert state ->> 'violations' = '1';
  assert state ->> 'submitted_at' is null;
  state := public.qm_attempt_action(attempt, 'violation', event_id => second_event, kind => 'blur');
  assert state ->> 'violations' = '2';
  assert state ->> 'reason' = 'violations';
  result := state -> 'result';
  state := public.qm_attempt_action(attempt, 'violation', event_id => second_event, kind => 'blur');
  assert state ->> 'violations' = '2' and state -> 'result' = result;
end;
$$;

rollback;
