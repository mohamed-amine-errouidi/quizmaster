begin;

-- Scores and pass/fail can disclose individual answers before corrections are released.
create function quizmaster_private.released_grade(target uuid, e public.exams) returns jsonb
language sql stable set search_path = '' as $$
  select to_jsonb(r) from public.results r
  where r.attempt_id = target and e.release_corrections and e.ends_at <= statement_timestamp()
$$;

revoke all on function quizmaster_private.released_grade(uuid, public.exams) from public, anon, authenticated;

create or replace function quizmaster_private.attempt_state(a public.exam_attempts, e public.exams) returns jsonb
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
    'result', quizmaster_private.released_grade(a.id, e)
  )
$$;

create or replace function public.qm_student_results() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare caller uuid := quizmaster_private.require_role('student');
begin
  perform quizmaster_private.finalize_due(null, caller);
  return coalesce((select jsonb_agg(jsonb_build_object(
    'attempt_id', a.id, 'title', e.title, 'mode', e.mode, 'submitted_at', a.submitted_at, 'reason', a.reason,
    'corrections_available', e.release_corrections and e.ends_at <= statement_timestamp(),
    'result', quizmaster_private.released_grade(a.id, e)
  ) order by a.submitted_at desc)
  from public.exam_attempts a join public.exams e on e.id = a.exam_id
  where a.student_id = caller and a.submitted_at is not null), '[]');
end;
$$;

commit;
