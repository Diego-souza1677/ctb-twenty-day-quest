-- Remove as respostas dadas às questões antigas do Dia 1 antes de o simulado
-- 20261220010001_simulado_dia_1.sql reescrever enunciado e gabarito dos itens 1 a 15.
-- Sem esta limpeza, as respostas antigas ficariam vinculadas a questões novas, com outro
-- gabarito, e distorceriam o placar. Atinge só respostas de questões de aulas do Dia 1.
delete from public.question_answers a
using public.cespe_questions q
join public.lessons l on l.id = q.lesson_id
join public.ctb_chapters c on c.id = l.chapter_id
where a.question_id = q.id
  and c.day_number = 1
  and c.user_id is not null;
