-- Trilhas de Direito do Bloco III na mesma fila de revisões do CTB e do CONTRAN.
-- Como no CONTRAN, day_number (review_schedules, review_cycle_questions) e module_number
-- (track_lessons, track_progress) guardam o número do módulo. Os nomes das trilhas
-- acompanham src/lib/tracks.ts e src/lib/learning.ts (REVIEW_TRACKS).
-- Só amplia as listas de trilhas aceitas; nenhuma linha existente muda.

-- As restrições antigas foram criadas inline e têm nome gerado pelo Postgres. Remove das quatro
-- tabelas toda restrição CHECK que seja só a lista de trilhas, nas duas formas que o Postgres
-- grava: CHECK ((track = ANY (ARRAY[...]))) e, com um valor só, CHECK ((track = 'contran'::text)).
-- As demais (a de chapter_id do CTB, a dos módulos CONTRAN) começam de outro jeito e continuam.
do $$
declare
  r record;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname
    from pg_constraint c
    where c.contype = 'c'
      and c.conrelid in (
        'public.track_lessons'::regclass,
        'public.track_progress'::regclass,
        'public.review_schedules'::regclass,
        'public.review_cycle_questions'::regclass
      )
      and pg_get_constraintdef(c.oid) ~ '^CHECK \(\(track = (ANY \(ARRAY\[.*\]\)|''[a-z_]+''::text)\)\)$'
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end
$$;

alter table public.track_lessons
  add constraint track_lessons_track_check check (track in (
    'contran', 'igualdade_racial', 'adm', 'const', 'leg_esp', 'penal', 'proc_penal', 'dh'));

alter table public.track_progress
  add constraint track_progress_track_check check (track in (
    'contran', 'igualdade_racial', 'adm', 'const', 'leg_esp', 'penal', 'proc_penal', 'dh'));

alter table public.review_schedules
  add constraint review_schedules_track_check check (track in (
    'ctb', 'contran', 'igualdade_racial', 'adm', 'const', 'leg_esp', 'penal', 'proc_penal', 'dh'));

alter table public.review_cycle_questions
  add constraint review_cycle_questions_track_check check (track in (
    'ctb', 'contran', 'igualdade_racial', 'adm', 'const', 'leg_esp', 'penal', 'proc_penal', 'dh'));

-- Trava: cada tabela termina com exatamente uma restrição de trilha, a nova e com as 7 trilhas
-- de Direito. Se não, a migração falha inteira e nada muda.
do $$
declare
  t text;
  n int;
begin
  foreach t in array array['track_lessons', 'track_progress', 'review_schedules', 'review_cycle_questions']
  loop
    select count(*) into n
    from pg_constraint c
    where c.contype = 'c'
      and c.conrelid = ('public.' || t)::regclass
      and pg_get_constraintdef(c.oid) ~ '^CHECK \(\(track = (ANY \(ARRAY\[.*\]\)|''[a-z_]+''::text)\)\)$';
    if n <> 1 then
      raise exception '%: % restrições de trilha (esperada 1)', t, n;
    end if;
    if not exists (
      select 1 from pg_constraint c
      where c.conrelid = ('public.' || t)::regclass
        and c.conname = t || '_track_check'
        and pg_get_constraintdef(c.oid) like '%''igualdade_racial''%'
        and pg_get_constraintdef(c.oid) like '%''proc_penal''%'
    ) then
      raise exception '%: restrição nova ausente', t;
    end if;
  end loop;
end
$$;

-- Módulos de Direito numerados de 1 a 10, como os do CONTRAN.
alter table public.review_schedules
  drop constraint if exists review_schedules_law_module_check;
alter table public.review_schedules
  add constraint review_schedules_law_module_check
  check (track in ('ctb', 'contran') or day_number between 1 and 10);
