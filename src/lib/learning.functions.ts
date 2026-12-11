import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { officialItemSchema, recentExam, RECENT_EXAM_YEARS, QUEST_MATERIA } from "./quest";
import {
  BLOCK_SIZE,
  LEVELS,
  LEVEL_DIFFICULTIES,
  levelFromDifficulty,
  reviewBucket,
  type AnswerRecord,
} from "./learning";

const level = z.enum(LEVELS);
const tz = z.string().min(1).max(64).default("America/Sao_Paulo");
const fail = (e: unknown, fallback: string) =>
  e instanceof z.ZodError
    ? "A Quest API retornou um formato inesperado. Tente novamente."
    : e instanceof Error
      ? e.message
      : fallback;

// ---------- Banco de Questões ----------
export const getBank = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("question_blocks")
      .select("id,day_number,level,status,total,correct,created_at,finished_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error("Não foi possível carregar seus blocos.");
    return data ?? [];
  });

export const startBlock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ day: z.number().int().min(1).max(20), level }))
  .handler(async ({ data, context }) => {
    try {
      const { data: chapter } = await context.supabase
        .from("ctb_chapters")
        .select("id,roman_numeral")
        .eq("user_id", context.userId)
        .eq("day_number", data.day)
        .maybeSingle();
      if (!chapter)
        return { id: null, error: "Prepare o CTB em Materiais de apoio antes de abrir o banco." };
      const { data: open } = await context.supabase
        .from("question_blocks")
        .select("id")
        .eq("user_id", context.userId)
        .eq("chapter_id", chapter.id)
        .eq("level", data.level)
        .eq("status", "in_progress")
        .maybeSingle();
      if (open) return { id: open.id, error: null };
      const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
      const usedIds = async () => {
        const { data: blocks } = await context.supabase
          .from("question_blocks")
          .select("id")
          .eq("user_id", context.userId)
          .eq("chapter_id", chapter.id)
          .eq("level", data.level);
        if (!blocks?.length) return new Set<string>();
        const { data: items } = await context.supabase
          .from("question_block_items")
          .select("question_id")
          .in(
            "block_id",
            blocks.map((b) => b.id),
          );
        return new Set((items ?? []).map((i) => i.question_id));
      };
      const available = async () => {
        const used = await usedIds();
        const { data: rows } = await context.supabase
          .from("official_questions")
          .select("id")
          .eq("user_id", context.userId)
          .eq("chapter_id", chapter.id)
          .eq("nivel", data.level)
          .in("prova_ano", RECENT_EXAM_YEARS)
          .order("prova_ano", { ascending: false })
          .limit(500);
        return (rows ?? []).filter((r) => !used.has(r.id)).map((r) => r.id);
      };
      let ids = await available();
      if (ids.length < BLOCK_SIZE) {
        const { questRequest, officialRow } = await import("./quest.server");
        const subjects = z.object({ data: z.object({ items: z.array(z.string()) }) }).parse(
          await questRequest("/filtros/assuntos", {
            materia: QUEST_MATERIA,
            q: `capítulo ${chapter.roman_numeral}`,
            per_page: "100",
          }),
        );
        const assunto = subjects.data.items.find((s) =>
          s.toLowerCase().startsWith(`capítulo ${chapter.roman_numeral.toLowerCase()} -`),
        );
        let requests = 0;
        if (assunto)
          outer: for (const year of RECENT_EXAM_YEARS)
            for (const d of LEVEL_DIFFICULTIES[data.level]) {
              const hash = JSON.stringify(["bank", chapter.id, assunto, year, d]);
              const { data: cursor } = await context.supabase
                .from("quest_api_cursors")
                .select("next_cursor,has_more")
                .eq("user_id", context.userId)
                .eq("filter_hash", hash)
                .maybeSingle();
              if (cursor && !cursor.has_more) continue;
              if (requests++ >= 8) break outer;
              const body = z
                .object({
                  data: z.object({
                    items: z.array(
                      officialItemSchema.extend({ dificuldade: z.number().nullish() }),
                    ),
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
                    per_page: "20",
                    ano: year,
                    materia: QUEST_MATERIA,
                    assunto,
                    dificuldade: String(d),
                    ...(cursor?.next_cursor ? { after_id: cursor.next_cursor } : {}),
                  }),
                );
              const rows = body.data.items
                .filter((q) => recentExam(q, year))
                .map((q) => ({
                  ...officialRow(q, year, context.userId, chapter.id),
                  dificuldade: q.dificuldade ?? d,
                  nivel: levelFromDifficulty(q.dificuldade ?? d),
                }));
              if (rows.length) {
                const { error } = await admin
                  .from("official_questions")
                  .upsert(rows, { onConflict: "user_id,quest_api_id" });
                if (error) throw new Error("Não foi possível salvar as questões.");
              }
              await admin.from("quest_api_cursors").upsert(
                {
                  user_id: context.userId,
                  filter_hash: hash,
                  next_cursor: body.data.next_cursor,
                  has_more: body.data.has_more,
                },
                { onConflict: "user_id,filter_hash" },
              );
              ids = await available();
              if (ids.length >= BLOCK_SIZE) break outer;
            }
      }
      if (!ids.length)
        return {
          id: null,
          error:
            "Não há questões CEBRASPE de 2026–2024 neste capítulo e nível na Quest API. Provas mais antigas não são usadas.",
        };
      const { data: block, error } = await admin
        .from("question_blocks")
        .insert({
          user_id: context.userId,
          chapter_id: chapter.id,
          day_number: data.day,
          level: data.level,
          total: Math.min(ids.length, BLOCK_SIZE),
        })
        .select("id")
        .single();
      if (error || !block) throw new Error("Não foi possível criar o bloco.");
      const { error: itemError } = await admin.from("question_block_items").insert(
        ids.slice(0, BLOCK_SIZE).map((question_id, i) => ({
          block_id: block.id,
          user_id: context.userId,
          question_id,
          position: i + 1,
        })),
      );
      if (itemError) throw new Error("Não foi possível montar o bloco.");
      return { id: block.id, error: null };
    } catch (e) {
      return { id: null, error: fail(e, "Não foi possível abrir o bloco.") };
    }
  });

export const getBlock = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: block } = await context.supabase
      .from("question_blocks")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!block) return null;
    const { data: items } = await context.supabase
      .from("question_block_items")
      .select("position,answer,is_correct,question_id")
      .eq("block_id", block.id)
      .order("position");
    const { data: questions } = await context.supabase
      .from("official_questions")
      .select("*")
      .in(
        "id",
        (items ?? []).map((i) => i.question_id),
      );
    const { officialDto } = await import("./quest.server");
    const finished = block.status === "finished";
    return {
      block,
      items: (items ?? []).map((i) => {
        const q = questions?.find((x) => x.id === i.question_id);
        const dto = q ? officialDto(q) : null;
        // Keys and commentary stay hidden while the block is being solved.
        const question =
          dto && !finished
            ? {
                ...dto,
                gabarito: null,
                ai_explanation: null,
                legal_basis: null,
                legislative_status_note: null,
              }
            : dto;
        return { ...i, is_correct: finished ? i.is_correct : null, question };
      }),
    };
  });

export const answerBlockItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid(),
      position: z.number().int().min(1).max(20),
      answer: z.boolean(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { data: block } = await context.supabase
      .from("question_blocks")
      .select("status")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (block?.status !== "in_progress") return { error: "Este bloco já foi finalizado." };
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { error } = await admin
      .from("question_block_items")
      .update({ answer: data.answer })
      .eq("block_id", data.id)
      .eq("user_id", context.userId)
      .eq("position", data.position);
    return { error: error ? "Não foi possível salvar sua resposta." : null };
  });

export const finishBlock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    try {
      const { data: block } = await context.supabase
        .from("question_blocks")
        .select("id,status")
        .eq("id", data.id)
        .eq("user_id", context.userId)
        .maybeSingle();
      if (!block) throw new Error("Bloco não encontrado.");
      if (block.status === "finished") return { error: null };
      const { data: items } = await context.supabase
        .from("question_block_items")
        .select("id,answer,question_id")
        .eq("block_id", block.id);
      const { ensureOfficialKey } = await import("./quest.server");
      const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
      let correct = 0;
      for (const item of items ?? []) {
        const key = await ensureOfficialKey(item.question_id, context.userId);
        const is_correct = item.answer === null ? null : item.answer === (key === "C");
        if (is_correct) correct++;
        await admin.from("question_block_items").update({ is_correct }).eq("id", item.id);
      }
      const { error } = await admin
        .from("question_blocks")
        .update({ status: "finished", correct, finished_at: new Date().toISOString() })
        .eq("id", block.id);
      if (error) throw new Error("Não foi possível registrar o resultado.");
      return { error: null };
    } catch (e) {
      return { error: fail(e, "Não foi possível finalizar o bloco. Tente novamente.") };
    }
  });

// ---------- Diagnóstico ----------
const article = (basis: string) => basis.match(/Art\.?\s*\d+(?:-[A-Z]+)?/i)?.[0] ?? "";
export const getDiagnosisData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const s = context.supabase,
      uid = context.userId;
    const [chapters, lessons, generated, genAnswers, official, offAnswers, items, reviews] =
      await Promise.all([
        s.from("ctb_chapters").select("id,day_number").eq("user_id", uid),
        s.from("lessons").select("id,chapter_id").eq("user_id", uid),
        s.from("cespe_questions").select("id,lesson_id,is_correct,legal_basis").eq("user_id", uid),
        s.from("question_answers").select("question_id,answer,answered_at").eq("user_id", uid),
        s.from("official_questions").select("id,chapter_id,assunto,gabarito").eq("user_id", uid),
        s
          .from("official_question_answers")
          .select("question_id,answer,answered_at")
          .eq("user_id", uid),
        s
          .from("question_block_items")
          .select("question_id,is_correct,question_blocks!inner(finished_at)")
          .eq("user_id", uid)
          .not("is_correct", "is", null),
        s.from("review_answers").select("question_id,is_correct,answered_at").eq("user_id", uid),
      ]);
    const dayOf = new Map((chapters.data ?? []).map((c) => [c.id, c.day_number]));
    const lessonDay = new Map(
      (lessons.data ?? []).map((l) => [l.id, dayOf.get(l.chapter_id) ?? 0]),
    );
    const gen = new Map((generated.data ?? []).map((q) => [q.id, q]));
    const off = new Map((official.data ?? []).map((q) => [q.id, q]));
    const records: AnswerRecord[] = [];
    const genRecord = (id: string, ok: boolean, at: string) => {
      const q = gen.get(id);
      if (!q) return;
      const day = lessonDay.get(q.lesson_id) ?? 0;
      records.push({
        chapter: day,
        subject: article(q.legal_basis)
          ? `Cap. ${day} · ${article(q.legal_basis)}`
          : `Capítulo ${day}`,
        correct: ok,
        at,
      });
    };
    for (const a of genAnswers.data ?? [])
      genRecord(a.question_id, a.answer === gen.get(a.question_id)?.is_correct, a.answered_at);
    for (const a of reviews.data ?? []) genRecord(a.question_id, a.is_correct, a.answered_at);
    const offRecord = (id: string, ok: boolean, at: string) => {
      const q = off.get(id);
      if (q)
        records.push({
          chapter: dayOf.get(q.chapter_id) ?? 0,
          subject: q.assunto,
          correct: ok,
          at,
        });
    };
    for (const a of offAnswers.data ?? []) {
      const key = off.get(a.question_id)?.gabarito;
      if (key === "C" || key === "E")
        offRecord(a.question_id, a.answer === (key === "C"), a.answered_at);
    }
    for (const i of items.data ?? []) {
      const b = i.question_blocks as unknown as { finished_at: string | null };
      if (b.finished_at) offRecord(i.question_id, !!i.is_correct, b.finished_at);
    }
    return records.filter((r) => r.chapter > 0);
  });

// ---------- Revisões ----------
export const getReviews = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ timeZone: tz }))
  .handler(async ({ data, context }) => {
    const { data: done } = await context.supabase
      .from("ctb_chapters")
      .select("id,day_number")
      .eq("user_id", context.userId)
      .eq("status", "completed");
    const { data: existing } = await context.supabase
      .from("review_schedules")
      .select("chapter_id")
      .eq("user_id", context.userId);
    const have = new Set((existing ?? []).map((r) => r.chapter_id));
    for (const c of done ?? [])
      if (!have.has(c.id))
        await (
          await import("./learning.server")
        ).scheduleChapterReviews(context.userId, c, new Date(), data.timeZone);
    const { data: rows, error } = await context.supabase
      .from("review_schedules")
      .select("*")
      .eq("user_id", context.userId)
      .order("due_at");
    if (error) throw new Error("Não foi possível carregar suas revisões.");
    return rows ?? [];
  });

async function ownedReview(
  supabase: typeof import("@/integrations/supabase/client").supabase,
  userId: string,
  id: string,
) {
  const { data } = await supabase
    .from("review_schedules")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  return data;
}

export const getReview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const review = await ownedReview(context.supabase, context.userId, data.id);
    if (!review) return null;
    const { data: chapter } = await context.supabase
      .from("ctb_chapters")
      .select("roman_numeral,title,article_range,day_number")
      .eq("id", review.chapter_id)
      .single();
    const { data: lesson } = await context.supabase
      .from("lessons")
      .select("id,content_markdown")
      .eq("chapter_id", review.chapter_id)
      .maybeSingle();
    const { data: questions } = lesson
      ? await context.supabase
          .from("cespe_questions")
          .select("*")
          .eq("lesson_id", lesson.id)
          .order("item_number")
      : { data: [] };
    const ids = (questions ?? []).map((q) => q.id);
    const [{ data: prior }, { data: priorReviews }, { data: mine }] = await Promise.all([
      context.supabase.from("question_answers").select("question_id,answer").in("question_id", ids),
      context.supabase
        .from("review_answers")
        .select("question_id,is_correct")
        .eq("user_id", context.userId)
        .neq("review_id", review.id)
        .in("question_id", ids),
      context.supabase
        .from("review_answers")
        .select("question_id,answer,is_correct")
        .eq("review_id", review.id),
    ]);
    const wrong = new Set([
      ...(prior ?? [])
        .filter((a) => questions?.find((q) => q.id === a.question_id)?.is_correct !== a.answer)
        .map((a) => a.question_id),
      ...(priorReviews ?? []).filter((a) => !a.is_correct).map((a) => a.question_id),
    ]);
    const ordered = [...(questions ?? [])]
      .sort(
        (a, b) =>
          Number(wrong.has(b.id)) - Number(wrong.has(a.id)) || a.item_number - b.item_number,
      )
      .slice(0, 10)
      .map((q) => {
        const answered = mine?.find((m) => m.question_id === q.id);
        return {
          id: q.id,
          statement: q.statement,
          previouslyWrong: wrong.has(q.id),
          answer: answered?.answer ?? null,
          is_correct: answered ? answered.is_correct : null,
          key: answered ? q.is_correct : null,
          legal_basis: answered ? q.legal_basis : null,
          detailed_explanation: answered ? q.detailed_explanation : null,
        };
      });
    return {
      review,
      bucket: reviewBucket(review.due_at, review.completed_at, new Date(), review.time_zone),
      chapter,
      lesson: lesson?.content_markdown ?? "",
      questions: ordered,
    };
  });

export const answerReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ id: z.string().uuid(), questionId: z.string().uuid(), answer: z.boolean() }),
  )
  .handler(async ({ data, context }) => {
    const review = await ownedReview(context.supabase, context.userId, data.id);
    if (!review || review.completed_at) return { error: "Esta revisão já foi registrada." };
    if (reviewBucket(review.due_at, null, new Date(), review.time_zone) === "upcoming")
      return { error: "Esta revisão ainda não está liberada." };
    const { data: lesson } = await context.supabase
      .from("lessons")
      .select("id")
      .eq("chapter_id", review.chapter_id)
      .maybeSingle();
    const { data: q } = await context.supabase
      .from("cespe_questions")
      .select("is_correct,lesson_id")
      .eq("id", data.questionId)
      .maybeSingle();
    if (!q || q.lesson_id !== lesson?.id) return { error: "Questão não pertence a esta revisão." };
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { error } = await admin.from("review_answers").upsert(
      {
        review_id: review.id,
        user_id: context.userId,
        question_id: data.questionId,
        answer: data.answer,
        is_correct: data.answer === q.is_correct,
      },
      { onConflict: "review_id,question_id", ignoreDuplicates: true },
    );
    return { error: error ? "Não foi possível salvar sua resposta." : null };
  });

export const completeReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const review = await ownedReview(context.supabase, context.userId, data.id);
    if (!review) return { error: "Revisão não encontrada." };
    if (review.completed_at) return { error: null };
    const { data: answers } = await context.supabase
      .from("review_answers")
      .select("is_correct")
      .eq("review_id", review.id);
    if (!answers?.length)
      return { error: "Responda ao menos uma questão para registrar a revisão." };
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { error } = await admin
      .from("review_schedules")
      .update({
        completed_at: new Date().toISOString(),
        answered: answers.length,
        correct: answers.filter((a) => a.is_correct).length,
      })
      .eq("id", review.id);
    return { error: error ? "Não foi possível registrar a revisão." : null };
  });
