-- Day 2 (Capítulo II, Sistema Nacional de Trânsito) ends at art. 25-A (Lei nº 14.071/2020),
-- not at art. 25. The original seed (drizzle/migrations/0000) wrote 'Arts. 5º a 25', and the
-- lesson importer never rewrites article_range of an existing chapter, so the lesson header
-- kept the old range. Fixes the catalog row and every per-user copy.
update public.ctb_chapters
set article_range = 'Arts. 5º a 25-A'
where day_number = 2
  and article_range = 'Arts. 5º a 25';
