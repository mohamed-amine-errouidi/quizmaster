begin;

create schema quizmaster_private;
revoke all on schema quizmaster_private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 100),
  role text not null default 'student' check (role in ('student', 'professor')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id),
  title jsonb not null,
  category jsonb not null,
  category_key text,
  difficulty text not null check (difficulty in ('facile', 'moyen', 'difficile')),
  local_id text check (char_length(local_id) <= 200),
  unique (owner_id, local_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  position integer not null check (position between 0 and 199),
  prompt jsonb not null,
  explanation jsonb,
  studied_language text check (studied_language in ('fr', 'en', 'ar')),
  difficulty text check (difficulty in ('facile', 'moyen', 'difficile')),
  unique (quiz_id, position),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  position integer not null check (position between 0 and 3),
  label jsonb not null,
  is_correct boolean not null,
  unique (question_id, position),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index answers_one_correct on public.answers(question_id) where is_correct;

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid references public.quizzes(id) on delete set null,
  owner_id uuid not null references public.profiles(id),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  mode text not null check (mode in ('classique', 'entrainement', 'examen', 'survie', 'challenge', 'chrono-global', 'global-historique')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  duration_seconds integer not null check (duration_seconds between 30 and 14400),
  points_per_correct integer not null check (points_per_correct between 1 and 100),
  pass_percent integer not null check (pass_percent between 0 and 100),
  max_violations integer not null default 3 check (max_violations between 1 and 20),
  published boolean not null default false,
  release_corrections boolean not null default false,
  access_code text unique check (access_code ~ '^[0-9A-F]{12}$'),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'array' and jsonb_array_length(snapshot) between 5 and 200),
  check (isfinite(starts_at) and isfinite(ends_at) and ends_at >= starts_at + make_interval(secs => duration_seconds)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index exams_owner_date on public.exams(owner_id, starts_at);
create index exams_published_dates on public.exams(ends_at, starts_at) where published;
create index exams_quiz_id on public.exams(quiz_id);

create table public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id),
  student_id uuid not null references public.profiles(id),
  started_at timestamptz not null,
  deadline timestamptz not null check (deadline > started_at),
  submitted_at timestamptz,
  reason text check (reason in ('manual', 'timeout', 'violations', 'complete')),
  question_index integer not null default 0,
  question_started_at timestamptz not null,
  check ((submitted_at is null) = (reason is null)),
  unique (exam_id, student_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index exam_attempts_student on public.exam_attempts(student_id, started_at);
create index exam_attempts_due on public.exam_attempts(deadline) where submitted_at is null;

create table public.student_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.exam_attempts(id),
  question_id uuid not null,
  choice integer check (choice between 0 and 3),
  remaining_ms integer not null default 0 check (remaining_ms between 0 and 15000),
  unique (attempt_id, question_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.results (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique references public.exam_attempts(id),
  score integer not null,
  max_score integer not null check (max_score > 0),
  correct_count integer not null,
  question_count integer not null check (question_count > 0),
  passed boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.exam_violations (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.exam_attempts(id),
  event_id uuid not null,
  kind text not null check (kind in ('hidden', 'fullscreen', 'blur')),
  unique (attempt_id, event_id),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now()
);
create index exam_violations_attempt_date on public.exam_violations(attempt_id, created_at);

create function quizmaster_private.touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

create function quizmaster_private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 100), ''), 'QuizMaster'));
  return new;
end;
$$;

create trigger quizmaster_create_profile after insert on auth.users
for each row execute function quizmaster_private.create_profile();

insert into public.profiles (id, display_name)
select id, coalesce(nullif(left(btrim(raw_user_meta_data ->> 'display_name'), 100), ''), 'QuizMaster')
from auth.users on conflict (id) do nothing;

do $$
declare table_name text;
begin
  foreach table_name in array array['profiles','quizzes','questions','answers','exams','exam_attempts','student_answers','results','exam_violations'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated', table_name);
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function quizmaster_private.touch()', table_name);
  end loop;
end;
$$;

-- All assessed reads and writes use explicitly granted RPCs. Direct access only exposes the caller's profile.
grant select on public.profiles to authenticated;
create policy own_verified_profile on public.profiles for select to authenticated
using (id = (select auth.uid()));

create function quizmaster_private.require_role(expected text) returns uuid
language plpgsql stable set search_path = '' as $$
declare caller uuid := auth.uid();
begin
  if not exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.id = caller and p.role = expected and u.email_confirmed_at is not null
  ) then
    raise exception 'role_required' using errcode = '42501';
  end if;
  return caller;
end;
$$;

revoke all on all functions in schema quizmaster_private from public, anon, authenticated;
commit;
