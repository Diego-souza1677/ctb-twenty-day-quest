REVOKE ALL ON public.official_questions,public.quest_api_cursors,public.official_question_answers FROM anon,authenticated;
GRANT SELECT ON public.official_questions,public.quest_api_cursors,public.official_question_answers TO authenticated;
GRANT ALL ON public.official_questions,public.quest_api_cursors,public.official_question_answers TO service_role;