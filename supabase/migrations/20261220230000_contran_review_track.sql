-- Revisões espaçadas da trilha CONTRAN na mesma fila do CTB.
-- Na trilha contran, day_number guarda o número do módulo (1 a 10),
-- como em review_cycle_questions.

-- 1. review_schedules passa a ter trilha; chapter_id só existe no CTB.
alter table public.review_schedules
  add column if not exists track text not null default 'ctb';

alter table public.review_schedules
  drop constraint if exists review_schedules_track_check;
alter table public.review_schedules
  add constraint review_schedules_track_check check (track in ('ctb', 'contran'));

alter table public.review_schedules
  alter column chapter_id drop not null;

alter table public.review_schedules
  drop constraint if exists review_schedules_track_chapter_check;
alter table public.review_schedules
  add constraint review_schedules_track_chapter_check
  check ((track = 'ctb') = (chapter_id is not null));

alter table public.review_schedules
  drop constraint if exists review_schedules_contran_module_check;
alter table public.review_schedules
  add constraint review_schedules_contran_module_check
  check (track <> 'contran' or day_number between 1 and 10);

-- Chave única das duas trilhas. A antiga (user_id, chapter_id, stage) continua
-- valendo para o CTB e ignora as linhas CONTRAN (chapter_id nulo).
create unique index if not exists review_schedules_user_track_unit_stage_key
  on public.review_schedules (user_id, track, day_number, stage);

-- 2. Conclusão de módulo por aluno. Só o servidor grava; o aluno lê as suas.
create table if not exists public.track_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  track text not null check (track in ('contran')),
  module_number integer not null check (module_number between 1 and 10),
  completed_at timestamptz not null default now(),
  time_zone text not null default 'America/Sao_Paulo',
  created_at timestamptz not null default now(),
  unique (user_id, track, module_number)
);

alter table public.track_progress enable row level security;

drop policy if exists "track_progress_select_own" on public.track_progress;
create policy "track_progress_select_own" on public.track_progress
  for select to authenticated using (auth.uid() = user_id);

grant select on public.track_progress to authenticated;
grant select, insert, update, delete on public.track_progress to service_role;
