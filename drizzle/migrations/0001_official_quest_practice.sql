CREATE TABLE public.official_questions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, chapter_id uuid NOT NULL REFERENCES public.ctb_chapters(id) ON DELETE CASCADE, quest_api_id text NOT NULL, numero text NOT NULL DEFAULT '', enunciado_html text NOT NULL, textos_associados jsonb NOT NULL DEFAULT '[]', alternativas jsonb NOT NULL DEFAULT '[]', gabarito text, prova_orgao text NOT NULL DEFAULT '', prova_cargo text NOT NULL DEFAULT '', prova_ano text NOT NULL DEFAULT '', prova_banca text NOT NULL DEFAULT '', materia text NOT NULL DEFAULT '', assunto text NOT NULL DEFAULT '', anexos jsonb NOT NULL DEFAULT '[]', ai_explanation text, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,quest_api_id)
);
CREATE INDEX official_questions_chapter_id_idx ON public.official_questions(chapter_id);
CREATE INDEX official_questions_user_chapter_idx ON public.official_questions(user_id,chapter_id,created_at);
CREATE TABLE public.quest_api_cursors (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, filter_hash text NOT NULL, next_cursor text, has_more boolean NOT NULL DEFAULT true, UNIQUE(user_id,filter_hash));
CREATE TABLE public.official_question_answers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, question_id uuid NOT NULL REFERENCES public.official_questions(id) ON DELETE CASCADE, answer boolean NOT NULL, answered_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,question_id));
CREATE INDEX official_question_answers_question_idx ON public.official_question_answers(question_id);
GRANT SELECT ON public.official_questions,public.quest_api_cursors,public.official_question_answers TO authenticated;
GRANT ALL ON public.official_questions,public.quest_api_cursors,public.official_question_answers TO service_role;
ALTER TABLE public.official_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quest_api_cursors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.official_question_answers ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_official_read ON public.official_questions FOR SELECT TO authenticated USING(user_id=(select auth.uid()));
CREATE POLICY own_cursors_read ON public.quest_api_cursors FOR SELECT TO authenticated USING(user_id=(select auth.uid()));
CREATE POLICY own_official_answers_read ON public.official_question_answers FOR SELECT TO authenticated USING(user_id=(select auth.uid()));