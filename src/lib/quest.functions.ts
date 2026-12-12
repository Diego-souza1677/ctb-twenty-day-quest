import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  questFilters,
  officialItemSchema,
  recentExam,
  RECENT_EXAM_YEARS,
  filterIdentity,
} from "./quest";
const dayInput = z.object({ day: z.number().int().min(1).max(20) });
export const getOfficialPractice = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(dayInput)
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { lockedQuestionIds } = await import("./hybrid.server");
    const locked = await lockedQuestionIds(context.userId);
    const { data: chapter } = await context.supabase
      .from("ctb_chapters")
      .select("id")
      .eq("user_id", context.userId)
      .eq("day_number", data.day)
      .maybeSingle();
    if (!chapter) return { questions: [], answers: [] };
    const { data: questions, error } = await admin
      .from("official_questions")
      .select("*")
      .eq("chapter_id", chapter.id)
      .eq("user_id", context.userId)
      .eq("origin", "official")
      .in("prova_ano", RECENT_EXAM_YEARS)
      .order("prova_ano", { ascending: false })
      .order("created_at")
      .limit(100);
    if (error) throw new Error("Não foi possível carregar as questões oficiais.");
    const { data: answers, error: answerError } = await context.supabase
      .from("official_question_answers")
      .select("question_id,answer")
      .eq("user_id", context.userId)
      .in(
        "question_id",
        (questions ?? []).map((q) => q.id),
      );
    if (answerError) throw new Error("Não foi possível carregar suas respostas oficiais.");
    const { officialDto } = await import("./quest.server");
    return {
      questions: (questions ?? []).filter((q) => !locked.has(q.id)).map(officialDto),
      answers: answers ?? [],
    };
  });
export const getQuestSubjects = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      materia: z.string().min(1).max(200),
      q: z.string().max(100).default(""),
      page: z.number().int().min(1).max(100).default(1),
    }),
  )
  .handler(async ({ data }) => {
    const { questRequest } = await import("./quest.server");
    const body = z
      .object({ data: z.object({ items: z.array(z.string()), has_more: z.boolean() }) })
      .parse(
        await questRequest("/filtros/assuntos", {
          materia: data.materia,
          q: data.q,
          per_page: "100",
          page: String(data.page),
        }),
      );
    return body.data;
  });
export const fetchOfficialQuestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(questFilters)
  .handler(async ({ data, context }) => {
    try {
      const { data: chapter } = await context.supabase
        .from("ctb_chapters")
        .select("id")
        .eq("user_id", context.userId)
        .eq("day_number", data.day)
        .single();
      if (!chapter)
        return { error: "Prepare o CTB para este capítulo primeiro.", hasMore: true, added: 0 };
      let cachedQuery = context.supabase
        .from("official_questions")
        .select("id")
        .eq("chapter_id", chapter.id)
        .eq("origin", "official")
        .in("prova_ano", RECENT_EXAM_YEARS)
        .eq("materia", data.materia);
      if (data.assunto) cachedQuery = cachedQuery.eq("assunto", data.assunto);
      if (data.prf) cachedQuery = cachedQuery.ilike("prova_orgao", "%PRF%");
      const { data: cached, error: cachedError } = await cachedQuery.limit(1);
      if (cachedError) throw new Error("Não foi possível carregar as questões salvas.");
      if (cached?.length && !data.nextBatch)
        return { error: null, hasMore: true, added: 0, cached: true };
      const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
      for (const year of RECENT_EXAM_YEARS) {
        const hash = filterIdentity(data, chapter.id, year);
        const { data: cursor, error: cursorError } = await context.supabase
          .from("quest_api_cursors")
          .select("*")
          .eq("user_id", context.userId)
          .eq("filter_hash", hash)
          .maybeSingle();
        if (cursorError) throw new Error("Não foi possível recuperar sua posição de estudo.");
        if (cursor && !cursor.has_more) continue;
        const { questRequest } = await import("./quest.server");
        // Use exact values confirmed against the live catalog, and validate returned items.
        const body = z
          .object({
            data: z.object({
              items: z.array(officialItemSchema),
              next_cursor: z.string().nullable(),
              has_more: z.boolean(),
            }),
          })
          .parse(
            await questRequest("/questoes", {
              banca: "CESPE CEBRASPE",
              tipo: "certo e errado",
              anulada: "false",
              tem_gabarito: "true",
              include_gabarito: "false",
              include_total: "false",
              per_page: "10",
              ano: year,
              materia: data.materia,
              ...(data.assunto ? { assunto: data.assunto } : {}),
              ...(data.prf ? { orgao: "PRF" } : {}),
              ...(cursor?.next_cursor ? { after_id: cursor.next_cursor } : {}),
            }),
          );
        const rows = body.data.items
          .filter((q) => recentExam(q, year))
          .map((q) => ({
            user_id: context.userId,
            chapter_id: chapter.id,
            quest_api_id: q.id,
            numero: q.numero,
            enunciado_html: q.enunciado,
            textos_associados: q.textos_associados,
            alternativas: q.alternativas,
            prova_orgao:
              q.provas.find((p) => p.ano === year && /CEBRASPE/i.test(p.banca))?.orgao ?? "",
            prova_cargo:
              q.provas.find((p) => p.ano === year && /CEBRASPE/i.test(p.banca))?.cargo ?? "",
            prova_ano: q.provas.find((p) => p.ano === year && /CEBRASPE/i.test(p.banca))?.ano ?? "",
            prova_banca:
              q.provas.find((p) => p.ano === year && /CEBRASPE/i.test(p.banca))?.banca ?? "",
            materia: q.classificacao.materia,
            assunto: q.classificacao.assunto,
            anexos: [...q.anexos, ...q.alternativas.flatMap((a) => a.imagens)],
          }));
        let added = 0;
        if (rows.length) {
          const { data: saved, error } = await admin
            .from("official_questions")
            .upsert(rows, { onConflict: "user_id,quest_api_id", ignoreDuplicates: true })
            .select("id");
          if (error) throw new Error("Não foi possível salvar as questões.");
          added = saved?.length ?? 0;
        }
        const { error } = await admin.from("quest_api_cursors").upsert(
          {
            user_id: context.userId,
            filter_hash: hash,
            next_cursor: body.data.next_cursor,
            has_more: body.data.has_more,
          },
          { onConflict: "user_id,filter_hash" },
        );
        if (error) throw new Error("As questões foram salvas, mas a posição não. Tente novamente.");
        if (added || body.data.has_more)
          return { error: null, hasMore: body.data.has_more || year !== "2024", added };
      }
      return { error: null, hasMore: false, added: 0 };
    } catch (e) {
      return {
        error:
          e instanceof z.ZodError
            ? "Quest API retornou um formato inesperado. Tente novamente."
            : e instanceof Error
              ? e.message
              : "Não foi possível carregar questões oficiais.",
        hasMore: true,
        added: 0,
      };
    }
  });
export const answerOfficialQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid(),
      answer: z.boolean().optional(),
      forPrint: z.boolean().default(false),
    }),
  )
  .handler(async ({ data, context }) => {
    try {
      const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
      const { lockedQuestionIds } = await import("./hybrid.server");
      if ((await lockedQuestionIds(context.userId)).has(data.id))
        throw new Error("Conclua o bloco antes de consultar o gabarito e o comentário.");
      const { data: q, error } = await admin
        .from("official_questions")
        .select("*")
        .eq("id", data.id)
        .eq("user_id", context.userId)
        .single();
      if (error || !q) throw new Error("Questão não encontrada.");
      if (q.origin !== "official" || !RECENT_EXAM_YEARS.includes(q.prova_ano))
        throw new Error("Esta questão não faz parte da prática recente de 2026–2024.");
      const { questRequest, officialCommentary, currentChapterText } =
        await import("./quest.server");
      if (data.answer !== undefined) {
        const { error: saveError } = await admin
          .from("official_question_answers")
          .upsert(
            { user_id: context.userId, question_id: q.id, answer: data.answer },
            { onConflict: "user_id,question_id", ignoreDuplicates: true },
          );
        if (saveError) throw new Error("Não foi possível salvar sua resposta.");
      }
      let key = q.gabarito;
      if (!key) {
        const body = z
          .object({ data: z.object({ gabarito: z.enum(["C", "E"]) }) })
          .parse(await questRequest(`/questoes/${encodeURIComponent(q.quest_api_id)}/gabarito`));
        key = body.data.gabarito;
        const { error: saveError } = await admin
          .from("official_questions")
          .update({ gabarito: key })
          .eq("id", q.id)
          .eq("user_id", context.userId);
        if (saveError) throw new Error("Não foi possível salvar o gabarito.");
      }
      if (!q.ai_explanation || !q.legal_basis || q.legislative_audit_status === "pending") {
        const { data: chapter } = await context.supabase
          .from("ctb_chapters")
          .select("day_number")
          .eq("id", q.chapter_id)
          .single();
        if (!chapter) throw new Error("Capítulo não encontrado para revisão.");
        const source = await currentChapterText(chapter.day_number);
        const review = await officialCommentary(q.enunciado_html, key, source);
        const { error: saveError } = await admin
          .from("official_questions")
          .update(review)
          .eq("id", q.id)
          .eq("user_id", context.userId);
        if (saveError) throw new Error("Não foi possível salvar o comentário.");
      }
      return { error: null };
    } catch (e) {
      return {
        error:
          e instanceof z.ZodError
            ? "O gabarito oficial não está disponível no formato Certo/Errado."
            : e instanceof Error
              ? e.message
              : "Não foi possível conferir a questão oficial.",
      };
    }
  });
