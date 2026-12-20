-- Bloco próprio de questões de cada ciclo da revisão espaçada:
--   stage 1 = 24 horas (12 itens, Fixação), 2 = 7 dias (15 itens, Pegadinhas), 3 = 15 dias (15 itens, Nível Prova).
-- Uma única cópia por dia (não há cópia por aluno): o conteúdo é o mesmo para todos.
-- Os itens são semeados por migrações geradas com scripts/gerar-revisoes.mjs a partir de scripts/revisoes/dia-N.json.
-- Quando o ciclo de um dia não tem bloco próprio, a tela de revisão continua usando public.cespe_questions.
create table public.review_cycle_questions (
  id uuid primary key default gen_random_uuid(),
  track text not null default 'ctb' check (track in ('ctb', 'contran')),
  day_number integer not null check (day_number between 1 and 20),
  stage smallint not null check (stage between 1 and 3),
  item_number integer not null check (item_number >= 1),
  statement text not null,
  is_correct boolean not null,
  kind text not null check (kind in ('literalidade', 'pegadinha', 'situacao', 'integracao')),
  legal_basis text not null,
  detailed_explanation text not null,
  exam_alert text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (track, day_number, stage, item_number)
);

-- Sem policy de leitura: só o servidor (service role) lê a tabela, para que o gabarito e a explicação
-- não cheguem ao navegador antes de o aluno responder.
alter table public.review_cycle_questions enable row level security;

-- Uma resposta de revisão aponta para a questão do banco da aula (question_id) OU para a do ciclo.
alter table public.review_answers alter column question_id drop not null;
alter table public.review_answers
  add column cycle_question_id uuid references public.review_cycle_questions (id) on delete cascade;
alter table public.review_answers
  add constraint review_answers_one_question check (num_nonnulls(question_id, cycle_question_id) = 1);
create unique index review_answers_review_cycle_question_key
  on public.review_answers (review_id, cycle_question_id);
