-- Complementary lesson tracks (today: Resoluções CONTRAN, track = 'contran'), kept apart from
-- the 20-day CTB plan in ctb_chapters/lessons. Public catalog rows: no owner, read by everyone,
-- written only by the offline importer with the service role.
--
-- Idempotent: the table may already exist (it was first created outside this folder), so every
-- statement only adds what is missing. The grants are required: without them PostgREST answers
-- "permission denied for table track_lessons" to anon, authenticated and service_role alike.

create table if not exists public.track_lessons (
  id uuid primary key default gen_random_uuid(),
  track text not null check (track in ('contran')),
  module_number int not null check (module_number between 1 and 10),
  title text not null,
  resolutions text not null,
  content_markdown text not null,
  diagrams jsonb not null default '[]'::jsonb,
  roteiro_audio text,
  audio_url text,
  is_complete boolean not null default false,
  generated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (track, module_number)
);

alter table public.track_lessons enable row level security;

drop policy if exists "track_lessons are readable by everyone" on public.track_lessons;
create policy "track_lessons are readable by everyone"
  on public.track_lessons
  for select
  to anon, authenticated
  using (true);

grant select on public.track_lessons to anon, authenticated;
grant select, insert, update, delete on public.track_lessons to service_role;

create or replace function public.track_lessons_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists track_lessons_touch_updated_at on public.track_lessons;
create trigger track_lessons_touch_updated_at
  before update on public.track_lessons
  for each row execute function public.track_lessons_touch_updated_at();
