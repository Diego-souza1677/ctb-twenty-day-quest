import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canFinishHybrid, hideBankKey } from "./hybrid";
import {
  LEVELS,
  REVIEW_CYCLES,
  reviewBucket,
  reviewTrack,
  unitTag,
  type AnswerRecord,
} from "./learning";
import { contranModule, moduleLabel } from "./contran";
import { isLawTrack, LAW_TRACK_INFO, lawModule } from "./tracks";

const level = z.enum(LEVELS);
const tz = z.string().min(1).max(64).default("America/Sao_Paulo");
const fail = (e: unknown, fallback: string) =>
  e instanceof z.ZodError
    ? "Não foi possível validar o conteúdo recebido. Sua montagem foi salva; tente novamente."
    : e instanceof Error
      ? e.message
      : fallback;

// ---------- Banco de Questões ----------
export const getBank = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("question_blocks")
      .select("id,day_number,level,status,total,correct,created_at,finished_at,subject,hybrid")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error("Não foi possível carregar seus blocos.");
    return data ?? [];
  });

export const startBlock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      day: z.number().int().min(1).max(20),
      level,
      subject: z.string().max(300).default(""),
    }),
  )
  .handler(async ({ data, context }) => {
    try {
      const { assembleHybrid } = await import("./hybrid.server");
      return await assembleHybrid(context.userId, data);
    } catch (e) {
      // The real cause goes to the server log; the student sees a plain message.
      console.error(
        "startBlock failed",
        `day ${data.day} ${data.level}`,
        e instanceof z.ZodError
          ? `validation: ${JSON.stringify(e.issues)}`
          : e instanceof Error
            ? `${e.name}: ${e.message}`
            : String(e),
      );
      return {
        id: null,
        pending: false,
        count: 0,
        note: null,
        error: fail(
          e,
          "Não foi possível preparar o bloco. Sua montagem foi salva; tente novamente.",
        ),
      };
    }
  });

export const getBlock = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { data: block } = await context.supabase
      .from("question_blocks")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (!block) return null;
    const { data: items, error: itemsError } = await admin
      .from("question_block_items")
      .select("position,answer,is_correct,question_id")
      .eq("block_id", block.id)
      .eq("user_id", context.userId)
      .order("position");
    const { data: questions, error: questionsError } = await admin
      .from("official_questions")
      .select("*")
      .eq("user_id", context.userId)
      .in(
        "id",
        (items ?? []).map((i) => i.question_id),
      );
    if (itemsError || questionsError)
      throw new Error("Não foi possível carregar as questões do bloco.");
    if (block.status === "assembling" || block.status === "failed") return { block, items: [] };
    const { officialDto } = await import("./quest.server");
    const finished = block.status === "finished";
    return {
      block,
      items: (items ?? []).map((i) => {
        const q = questions?.find((x) => x.id === i.question_id);
        const dto = q ? officialDto(q) : null;
        // Keys and commentary stay hidden while the block is being solved.
        const question = dto && !finished ? hideBankKey(dto) : dto;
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
        .select("id,status,hybrid,total")
        .eq("id", data.id)
        .eq("user_id", context.userId)
        .maybeSingle();
      if (!block) throw new Error("Bloco não encontrado.");
      if (block.status === "finished") return { error: null };
      const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
      const { data: items, error: itemError } = await admin
        .from("question_block_items")
        .select("id,answer,question_id")
        .eq("block_id", block.id)
        .eq("user_id", context.userId);
      if (itemError) throw new Error("Não foi possível recuperar suas respostas.");
      if (
        block.hybrid &&
        (block.status !== "in_progress" ||
          !canFinishHybrid(
            items?.length ?? 0,
            (items ?? []).filter((i) => i.answer !== null).length,
          ))
      )
        throw new Error("Responda a todas as questões do bloco antes de finalizar.");
      const { ensureOfficialKey } = await import("./quest.server");
      let correct = 0;
      for (const item of items ?? []) {
        const key = await ensureOfficialKey(item.question_id, context.userId);
        const is_correct = item.answer === null ? null : item.answer === (key === "C");
        if (is_correct) correct++;
        const saved = await admin
          .from("question_block_items")
          .update({ is_correct })
          .eq("id", item.id)
          .eq("user_id", context.userId);
        if (saved.error) throw new Error("Não foi possível registrar a correção.");
      }
      const { error } = await admin
        .from("question_blocks")
        .update({ status: "finished", correct, finished_at: new Date().toISOString() })
        .eq("id", block.id);
      if (error) throw new Error("Não foi possível registrar o resultado.");
      return { error: null };
    } catch (e) {
      console.error("finishBlock failed", data.id, e instanceof Error ? e.message : String(e));
      return { error: fail(e, "Não foi possível finalizar o bloco. Tente novamente.") };
    }
  });

// ---------- Diagnóstico ----------
const article = (basis: string) => basis.match(/Art\.?\s*\d+(?:-[A-Z]+)?/i)?.[0] ?? "";
export const getDiagnosisData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const s = context.supabase,
      uid = context.userId;
    const [chapters, lessons, generated, genAnswers, official, offAnswers, items, reviews] =
      await Promise.all([
        s.from("ctb_chapters").select("id,day_number").eq("user_id", uid),
        s.from("lessons").select("id,chapter_id").eq("user_id", uid),
        s.from("cespe_questions").select("id,lesson_id,is_correct,legal_basis").eq("user_id", uid),
        s.from("question_answers").select("question_id,answer,answered_at").eq("user_id", uid),
        admin
          .from("official_questions")
          .select("id,chapter_id,assunto,gabarito,origin")
          .eq("user_id", uid),
        s
          .from("official_question_answers")
          .select("question_id,answer,answered_at")
          .eq("user_id", uid),
        admin
          .from("question_block_items")
          .select("id,question_id,is_correct,question_blocks!inner(finished_at)")
          .eq("user_id", uid)
          .not("is_correct", "is", null),
        s
          .from("review_answers")
          .select("id,question_id,cycle_question_id,is_correct,answered_at")
          .eq("user_id", uid),
      ]);
    if (
      [chapters, lessons, generated, genAnswers, official, offAnswers, items, reviews].some(
        (r) => r.error,
      )
    )
      throw new Error("Não foi possível carregar o diagnóstico completo.");
    const cycleIds = [
      ...new Set(
        (reviews.data ?? []).flatMap((a) => (a.cycle_question_id ? [a.cycle_question_id] : [])),
      ),
    ];
    const { data: cycleItems, error: cycleError } = cycleIds.length
      ? await admin
          .from("review_cycle_questions")
          .select("id,track,day_number,legal_basis")
          .in("id", cycleIds)
      : { data: [], error: null };
    if (cycleError) throw new Error("Não foi possível carregar o diagnóstico completo.");
    const cycle = new Map((cycleItems ?? []).map((q) => [q.id, q]));
    const dayOf = new Map((chapters.data ?? []).map((c) => [c.id, c.day_number]));
    const lessonDay = new Map(
      (lessons.data ?? []).map((l) => [l.id, dayOf.get(l.chapter_id) ?? 0]),
    );
    const gen = new Map((generated.data ?? []).map((q) => [q.id, q]));
    const off = new Map((official.data ?? []).map((q) => [q.id, q]));
    const records: AnswerRecord[] = [];
    // One record per saved answer row: the same row is never counted twice.
    const seen = new Set<string>();
    const once = (key: string) => (seen.has(key) ? false : (seen.add(key), true));
    const genRecord = (key: string, id: string, ok: boolean, at: string) => {
      const q = gen.get(id);
      if (!q || !once(key)) return;
      const day = lessonDay.get(q.lesson_id) ?? 0;
      records.push({
        chapter: day,
        origin: "generated",
        subject: article(q.legal_basis)
          ? `Cap. ${day} · ${article(q.legal_basis)}`
          : `Capítulo ${day}`,
        correct: ok,
        at,
      });
    };
    for (const a of genAnswers.data ?? [])
      genRecord(
        `lesson:${a.question_id}:${a.answered_at}`,
        a.question_id,
        a.answer === gen.get(a.question_id)?.is_correct,
        a.answered_at,
      );
    for (const a of reviews.data ?? []) {
      if (a.question_id) {
        genRecord(`review:${a.id}`, a.question_id, a.is_correct, a.answered_at);
        continue;
      }
      const q = a.cycle_question_id ? cycle.get(a.cycle_question_id) : undefined;
      if (!q || !once(`review:${a.id}`)) continue;
      const track = reviewTrack(q.track);
      records.push({
        chapter: q.day_number,
        track,
        origin: "generated",
        subject: article(q.legal_basis)
          ? `${unitTag(track, q.day_number)} · ${article(q.legal_basis)}`
          : track === "ctb"
            ? `Capítulo ${q.day_number}`
            : unitTag(track, q.day_number),
        correct: a.is_correct,
        at: a.answered_at,
      });
    }
    const offRecord = (key: string, id: string, ok: boolean, at: string) => {
      const q = off.get(id);
      if (q && once(key))
        records.push({
          chapter: dayOf.get(q.chapter_id) ?? 0,
          origin: q.origin === "generated" ? "generated" : "official",
          subject: q.assunto,
          correct: ok,
          at,
        });
    };
    for (const a of offAnswers.data ?? []) {
      const key = off.get(a.question_id)?.gabarito;
      if (key === "C" || key === "E")
        offRecord(
          `official:${a.question_id}:${a.answered_at}`,
          a.question_id,
          a.answer === (key === "C"),
          a.answered_at,
        );
    }
    for (const i of items.data ?? []) {
      const b = i.question_blocks as unknown as { finished_at: string | null };
      if (b.finished_at) offRecord(`block:${i.id}`, i.question_id, !!i.is_correct, b.finished_at);
    }
    return records.filter((r) => r.chapter > 0);
  });

// ---------- Revisões ----------
export const getReviews = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ timeZone: tz }))
  .handler(async ({ data, context }) => {
    const [{ data: done }, { data: modules }, { data: existing }] = await Promise.all([
      context.supabase
        .from("ctb_chapters")
        .select("id,day_number")
        .eq("user_id", context.userId)
        .eq("status", "completed"),
      context.supabase
        .from("track_progress")
        .select("track,module_number,completed_at")
        .eq("user_id", context.userId),
      context.supabase
        .from("review_schedules")
        .select("track,chapter_id,day_number")
        .eq("user_id", context.userId),
    ]);
    const have = new Set((existing ?? []).map((r) => r.chapter_id));
    const haveModule = new Set(
      (existing ?? []).filter((r) => r.track !== "ctb").map((r) => `${r.track}:${r.day_number}`),
    );
    const server = await import("./learning.server");
    for (const c of done ?? [])
      if (!have.has(c.id))
        await server.scheduleChapterReviews(context.userId, c, new Date(), data.timeZone);
    for (const m of modules ?? []) {
      const track = reviewTrack(m.track);
      if (track !== "ctb" && !haveModule.has(`${track}:${m.module_number}`))
        await server.scheduleUnitReviews(
          context.userId,
          { track, number: m.module_number, chapterId: null },
          new Date(m.completed_at),
          data.timeZone,
        );
    }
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
    const track = reviewTrack(review.track);
    const bucket = reviewBucket(review.due_at, review.completed_at, new Date(), review.time_zone);
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    let unit: { track: typeof track; eyebrow: string; title: string; subtitle: string };
    let lesson: { id: string; content_markdown: string } | null = null;
    if (track !== "ctb") {
      const meta =
        track === "contran"
          ? contranModule(review.day_number)
          : isLawTrack(track)
            ? lawModule(track, review.day_number)
            : undefined;
      const trackName = track === "contran" ? "Resoluções CONTRAN" : LAW_TRACK_INFO[track].title;
      const { data: row } = await admin
        .from("track_lessons")
        .select("title,resolutions,content_markdown")
        .eq("track", track)
        .eq("module_number", review.day_number)
        .eq("is_complete", true)
        .maybeSingle();
      unit = {
        track,
        eyebrow: `${moduleLabel(review.day_number)} · ${trackName.toUpperCase()}`,
        title: row?.title ?? meta?.title ?? trackName,
        subtitle:
          row?.resolutions ??
          (meta && "resolutions" in meta
            ? meta.resolutions
            : meta && "laws" in meta
              ? meta.laws
              : ""),
      };
      lesson = row ? { id: "", content_markdown: row.content_markdown } : null;
    } else {
      const [{ data: chapter }, { data: ctbLesson }] = await Promise.all([
        context.supabase
          .from("ctb_chapters")
          .select("roman_numeral,title,article_range")
          .eq("id", review.chapter_id ?? "")
          .maybeSingle(),
        context.supabase
          .from("lessons")
          .select("id,content_markdown")
          .eq("chapter_id", review.chapter_id ?? "")
          .maybeSingle(),
      ]);
      unit = {
        track,
        eyebrow: `CAPÍTULO ${chapter?.roman_numeral ?? review.day_number}`,
        title: chapter?.title ?? "",
        subtitle: chapter
          ? `Artigos relacionados: ${chapter.article_range} · Lei nº 9.503/1997`
          : "",
      };
      lesson = ctbLesson;
    }
    const { data: block, error: blockError } = await admin
      .from("review_cycle_questions")
      .select("*")
      .eq("track", track)
      .eq("day_number", review.day_number)
      .eq("stage", review.stage)
      .order("item_number");
    // Without its own block (or if it cannot be read), a CTB review falls back to the lesson
    // quiz; a module of any other track has no lesson quiz, so its review shows "Conteúdo em preparação".
    if (blockError) console.error("review_cycle_questions:", blockError.message);
    if (block?.length) {
      const { data: mine } = await context.supabase
        .from("review_answers")
        .select("cycle_question_id,answer,is_correct")
        .eq("review_id", review.id)
        .not("cycle_question_id", "is", null);
      return {
        review,
        bucket,
        unit,
        lesson: lesson?.content_markdown ?? "",
        cycle: REVIEW_CYCLES[review.stage] ?? null,
        questions: block.map((q) => {
          const answered = mine?.find((m) => m.cycle_question_id === q.id);
          return {
            id: q.id,
            statement: q.statement,
            previouslyWrong: false,
            answer: answered?.answer ?? null,
            is_correct: answered ? answered.is_correct : null,
            key: answered ? q.is_correct : null,
            legal_basis: answered ? q.legal_basis : null,
            detailed_explanation: answered ? q.detailed_explanation : null,
            exam_alert: answered ? q.exam_alert : null,
          };
        }),
      };
    }
    const { data: questions } =
      track === "ctb" && lesson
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
          exam_alert: null as string | null,
        };
      });
    return {
      review,
      bucket,
      unit,
      lesson: lesson?.content_markdown ?? "",
      cycle: null,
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
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { data: item } = await admin
      .from("review_cycle_questions")
      .select("is_correct,track,day_number,stage")
      .eq("id", data.questionId)
      .maybeSingle();
    if (item) {
      if (
        item.track !== reviewTrack(review.track) ||
        item.day_number !== review.day_number ||
        item.stage !== review.stage
      )
        return { error: "Questão não pertence a esta revisão." };
      const { error } = await admin.from("review_answers").upsert(
        {
          review_id: review.id,
          user_id: context.userId,
          cycle_question_id: data.questionId,
          answer: data.answer,
          is_correct: data.answer === item.is_correct,
        },
        { onConflict: "review_id,cycle_question_id", ignoreDuplicates: true },
      );
      return { error: error ? "Não foi possível salvar sua resposta." : null };
    }
    if (!review.chapter_id) return { error: "Questão não pertence a esta revisão." };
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
