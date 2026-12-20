-- Sem este grant o PostgREST responde "permission denied for table review_cycle_questions" até ao
-- service role. Só o servidor lê e grava a tabela: anon e authenticated continuam sem acesso, para
-- que o gabarito não chegue ao navegador antes da resposta.
grant select, insert, update, delete on public.review_cycle_questions to service_role;
