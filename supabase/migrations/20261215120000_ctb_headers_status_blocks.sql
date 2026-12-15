-- Data fixes for the lesson headers, chapter status and stuck question blocks.

-- Headers: the lessons cover these articles, the original seed stopped one article short.
update public.ctb_chapters set article_range = 'Arts. 256 a 268-A'
  where day_number = 16 and article_range = 'Arts. 256 a 268';
update public.ctb_chapters set article_range = 'Arts. 269 a 279-A'
  where day_number = 17 and article_range = 'Arts. 269 a 279';
update public.ctb_chapters set article_range = 'Arts. 280 a 290-A'
  where day_number = 18 and article_range = 'Arts. 280 a 290';

-- Day 13 also covers Capítulo XIII-A (moto-frete, arts. 139-A and 139-B).
update public.ctb_chapters set title = 'Da condução de escolares e do moto-frete'
  where day_number = 13 and title = 'Da condução de escolares';

-- Status: the lesson importer created every student chapter as 'in_progress', so chapters never
-- opened showed "Em estudo". Without any saved answer they go back to 'pending' ("A estudar");
-- opening the lesson now sets 'in_progress' (openChapter).
update public.ctb_chapters c set status = 'pending'
  where c.user_id is not null
    and c.status = 'in_progress'
    and not exists (
      select 1
      from public.question_answers qa
      join public.cespe_questions q on q.id = qa.question_id
      join public.lessons l on l.id = q.lesson_id
      where l.chapter_id = c.id
    );

-- Question blocks: a failed assembly used to stay 'assembling' forever ("Em preparação").
-- Blocks idle for more than a day are marked 'failed' so the student can retry them.
update public.question_blocks set status = 'failed', assembly_locked_at = null
  where status = 'assembling'
    and created_at < now() - interval '1 day'
    and (assembly_locked_at is null or assembly_locked_at < now() - interval '1 day');
