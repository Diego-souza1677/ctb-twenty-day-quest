CREATE TABLE public.ctb_chapters (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, day_number integer NOT NULL CHECK(day_number BETWEEN 1 AND 20), roman_numeral text NOT NULL, title text NOT NULL, article_range text NOT NULL, raw_markdown_text text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','in_progress','completed')), UNIQUE(user_id,day_number));
CREATE UNIQUE INDEX ctb_catalog_day ON public.ctb_chapters(day_number) WHERE user_id IS NULL;
CREATE INDEX ctb_chapters_user ON public.ctb_chapters(user_id,day_number);
GRANT SELECT ON public.ctb_chapters TO anon;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.ctb_chapters TO authenticated;
GRANT ALL ON public.ctb_chapters TO service_role;
ALTER TABLE public.ctb_chapters ENABLE ROW LEVEL SECURITY;
CREATE POLICY catalog_read ON public.ctb_chapters FOR SELECT TO anon USING(user_id IS NULL);
CREATE POLICY student_chapter_read ON public.ctb_chapters FOR SELECT TO authenticated USING(user_id IS NULL OR user_id=(select auth.uid()));
CREATE POLICY student_chapter_insert ON public.ctb_chapters FOR INSERT TO authenticated WITH CHECK(user_id=(select auth.uid()));
CREATE POLICY student_chapter_update ON public.ctb_chapters FOR UPDATE TO authenticated USING(user_id=(select auth.uid())) WITH CHECK(user_id=(select auth.uid()));
CREATE POLICY student_chapter_delete ON public.ctb_chapters FOR DELETE TO authenticated USING(user_id=(select auth.uid()));
CREATE TABLE public.reference_materials (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, title text NOT NULL, category text NOT NULL, extracted_text text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX reference_materials_user ON public.reference_materials(user_id,created_at DESC);
CREATE TABLE public.lessons (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, chapter_id uuid NOT NULL REFERENCES public.ctb_chapters(id) ON DELETE CASCADE, content_markdown text NOT NULL DEFAULT '', generated_at timestamptz NOT NULL DEFAULT now(), completed_batches integer NOT NULL DEFAULT 0, total_batches integer NOT NULL DEFAULT 0, is_complete boolean NOT NULL DEFAULT false, diagrams jsonb NOT NULL DEFAULT '[]', UNIQUE(user_id,chapter_id));
CREATE INDEX lessons_chapter ON public.lessons(chapter_id);
CREATE INDEX lessons_user ON public.lessons(user_id,generated_at DESC);
CREATE TABLE public.cespe_questions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE, item_number integer NOT NULL CHECK(item_number BETWEEN 1 AND 15), statement text NOT NULL, is_correct boolean NOT NULL, legal_basis text NOT NULL, detailed_explanation text NOT NULL, UNIQUE(lesson_id,item_number));
CREATE INDEX cespe_questions_lesson ON public.cespe_questions(lesson_id);
CREATE INDEX cespe_questions_user ON public.cespe_questions(user_id);
CREATE TABLE public.question_answers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, question_id uuid NOT NULL REFERENCES public.cespe_questions(id) ON DELETE CASCADE, answer boolean NOT NULL, answered_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,question_id));
CREATE INDEX question_answers_question ON public.question_answers(question_id);
CREATE INDEX question_answers_user ON public.question_answers(user_id,answered_at DESC);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.reference_materials,public.lessons,public.cespe_questions,public.question_answers TO authenticated;
GRANT ALL ON public.reference_materials,public.lessons,public.cespe_questions,public.question_answers TO service_role;
ALTER TABLE public.reference_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cespe_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_answers ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_materials ON public.reference_materials FOR ALL TO authenticated USING(user_id=(select auth.uid())) WITH CHECK(user_id=(select auth.uid()));
CREATE POLICY own_lessons ON public.lessons FOR ALL TO authenticated USING(user_id=(select auth.uid())) WITH CHECK(user_id=(select auth.uid()) AND EXISTS(SELECT 1 FROM public.ctb_chapters c WHERE c.id=chapter_id AND c.user_id=(select auth.uid())));
CREATE POLICY own_questions ON public.cespe_questions FOR ALL TO authenticated USING(user_id=(select auth.uid())) WITH CHECK(user_id=(select auth.uid()) AND EXISTS(SELECT 1 FROM public.lessons l WHERE l.id=lesson_id AND l.user_id=(select auth.uid())));
CREATE POLICY own_answers ON public.question_answers FOR ALL TO authenticated USING(user_id=(select auth.uid())) WITH CHECK(user_id=(select auth.uid()) AND EXISTS(SELECT 1 FROM public.cespe_questions q WHERE q.id=question_id AND q.user_id=(select auth.uid())));
INSERT INTO public.ctb_chapters(day_number,roman_numeral,title,article_range) VALUES
(1,'I','Disposições preliminares','Arts. 1º a 4º'),
(2,'II','Do Sistema Nacional de Trânsito','Arts. 5º a 25-A'),
(3,'III','Das normas gerais de circulação e conduta','Arts. 26 a 67-E'),
(4,'IV','Dos pedestres e condutores de veículos não motorizados','Arts. 68 a 71'),
(5,'V','Do cidadão','Arts. 72 e 73'),
(6,'VI','Da educação para o trânsito','Arts. 74 a 79'),
(7,'VII','Da sinalização de trânsito','Arts. 80 a 90'),
(8,'VIII','Da engenharia de tráfego, da operação, da fiscalização e do policiamento ostensivo de trânsito','Arts. 91 a 95'),
(9,'IX','Dos veículos','Arts. 96 a 117'),
(10,'X','Dos veículos em circulação internacional','Arts. 118 e 119'),
(11,'XI','Do registro de veículos','Arts. 120 a 129-B'),
(12,'XII','Do licenciamento','Arts. 130 a 135'),
(13,'XIII','Da condução de escolares e do moto-frete','Arts. 136 a 139-B'),
(14,'XIV','Da habilitação','Arts. 140 a 160'),
(15,'XV','Das infrações','Arts. 161 a 255'),
(16,'XVI','Das penalidades','Arts. 256 a 268-A'),
(17,'XVII','Das medidas administrativas','Arts. 269 a 279-A'),
(18,'XVIII','Do processo administrativo','Arts. 280 a 290-A'),
(19,'XIX','Dos crimes de trânsito','Arts. 291 a 312-B'),
(20,'XX','Disposições finais e transitórias','Arts. 313 a 341');