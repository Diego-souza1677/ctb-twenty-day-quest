ALTER TABLE public.official_questions ADD COLUMN IF NOT EXISTS dificuldade smallint, ADD COLUMN IF NOT EXISTS nivel text;
CREATE INDEX IF NOT EXISTS official_questions_user_chapter_nivel_idx ON public.official_questions (user_id, chapter_id, nivel);

CREATE TABLE public.question_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chapter_id uuid NOT NULL REFERENCES public.ctb_chapters(id) ON DELETE CASCADE,
  day_number smallint NOT NULL,
  level text NOT NULL,
  status text NOT NULL DEFAULT 'in_progress',
  total integer NOT NULL DEFAULT 0,
  correct integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX question_blocks_user_created_idx ON public.question_blocks (user_id, created_at DESC);
CREATE INDEX question_blocks_chapter_idx ON public.question_blocks (chapter_id);

CREATE TABLE public.question_block_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  block_id uuid NOT NULL REFERENCES public.question_blocks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.official_questions(id) ON DELETE CASCADE,
  position smallint NOT NULL,
  answer boolean,
  is_correct boolean,
  UNIQUE (block_id, question_id),
  UNIQUE (block_id, position)
);
CREATE INDEX question_block_items_user_idx ON public.question_block_items (user_id);
CREATE INDEX question_block_items_question_idx ON public.question_block_items (question_id);

CREATE TABLE public.review_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chapter_id uuid NOT NULL REFERENCES public.ctb_chapters(id) ON DELETE CASCADE,
  day_number smallint NOT NULL,
  stage smallint NOT NULL CHECK (stage BETWEEN 1 AND 3),
  studied_at timestamptz NOT NULL,
  due_at timestamptz NOT NULL,
  time_zone text NOT NULL DEFAULT 'America/Sao_Paulo',
  completed_at timestamptz,
  answered integer NOT NULL DEFAULT 0,
  correct integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, chapter_id, stage)
);
CREATE INDEX review_schedules_user_due_idx ON public.review_schedules (user_id, due_at);
CREATE INDEX review_schedules_chapter_idx ON public.review_schedules (chapter_id);

CREATE TABLE public.review_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id uuid NOT NULL REFERENCES public.review_schedules(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.cespe_questions(id) ON DELETE CASCADE,
  answer boolean NOT NULL,
  is_correct boolean NOT NULL,
  answered_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (review_id, question_id)
);
CREATE INDEX review_answers_user_idx ON public.review_answers (user_id, answered_at DESC);
CREATE INDEX review_answers_question_idx ON public.review_answers (question_id);

ALTER TABLE public.question_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_block_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_answers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students read own blocks" ON public.question_blocks FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Students read own block items" ON public.question_block_items FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Students read own reviews" ON public.review_schedules FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Students read own review answers" ON public.review_answers FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

REVOKE ALL ON public.question_blocks, public.question_block_items, public.review_schedules, public.review_answers FROM anon, authenticated;
GRANT SELECT ON public.question_blocks, public.question_block_items, public.review_schedules, public.review_answers TO authenticated;
GRANT ALL ON public.question_blocks, public.question_block_items, public.review_schedules, public.review_answers TO service_role;