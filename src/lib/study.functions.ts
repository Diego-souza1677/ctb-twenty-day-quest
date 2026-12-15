import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { sameLegalEdition } from "./quest";
import { CTB_URL, splitChapters, articleBatches, lessonUpdate } from "./study";
import { serializeMindMaps } from "./mindmap";

export const getCatalog = createServerFn({ method: "GET" }).handler(async () => {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  const client = createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("apikey", key);
        if (key.startsWith("sb_")) headers.delete("Authorization");
        return fetch(input, { ...init, headers });
      },
    },
  });
  const { data, error } = await client
    .from("ctb_chapters")
    .select("*")
    .is("user_id", null)
    .order("day_number");
  if (error) throw new Error("Não foi possível carregar o plano de estudos.");
  return data;
});
export const getStudy = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
    const { lockedQuestionIds } = await import("./hybrid.server");
    const locked = await lockedQuestionIds(context.userId);
    const [chapters, lessons, materials, questions, answers, officialQuestions, officialAnswers] =
      await Promise.all([
        context.supabase
          .from("ctb_chapters")
          .select("*")
          .eq("user_id", context.userId)
          .order("day_number"),
        context.supabase
          .from("lessons")
          .select("id,chapter_id,is_complete,completed_batches,total_batches,generated_at")
          .order("generated_at", { ascending: false })
          .limit(20),
        context.supabase
          .from("reference_materials")
          .select("id,title,category,created_at")
          .order("created_at", { ascending: false })
          .limit(100),
        context.supabase.from("cespe_questions").select("id,is_correct").limit(300),
        context.supabase.from("question_answers").select("question_id,answer").limit(300),
        admin
          .from("official_questions")
          .select("id,gabarito")
          .eq("user_id", context.userId)
          .eq("origin", "official")
          .in("prova_ano", ["2026", "2025", "2024"])
          .not("gabarito", "is", null)
          .limit(500),
        context.supabase.from("official_question_answers").select("question_id,answer").limit(500),
      ]);
    if (
      [chapters, lessons, materials, questions, answers, officialQuestions, officialAnswers].some(
        (r) => r.error,
      )
    )
      throw new Error("Não foi possível carregar seus estudos. Tente novamente.");
    return {
      chapters: chapters.data ?? [],
      lessons: lessons.data ?? [],
      materials: materials.data ?? [],
      questions: [
        ...(questions.data ?? []),
        ...(officialQuestions.data ?? [])
          .filter((q) => !locked.has(q.id))
          .map((q) => ({
            id: q.id,
            is_correct: q.gabarito === "C",
          })),
      ],
      answers: [...(answers.data ?? []), ...(officialAnswers.data ?? [])],
    };
  });
export const syncCTB = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ markdown: z.string().max(2000000).optional() }))
  .handler(async ({ data, context }) => {
    try {
      let text = data.markdown;
      if (!text) {
        const response = await fetch(CTB_URL, { signal: AbortSignal.timeout(20000) });
        if (!response.ok) throw new Error();
        text = await response.text();
      }
      const sections = splitChapters(text);
      const { data: catalog, error } = await context.supabase
        .from("ctb_chapters")
        .select("*")
        .is("user_id", null)
        .order("day_number");
      if (error || !catalog) throw new Error();
      const { data: existing } = await context.supabase
        .from("ctb_chapters")
        .select("day_number,raw_markdown_text,status")
        .eq("user_id", context.userId);
      if (
        existing?.some(
          (c) =>
            c.raw_markdown_text &&
            c.raw_markdown_text !== sections.find((s) => s.day_number === c.day_number)?.text,
        )
      )
        return {
          error:
            "Você já tem uma edição do CTB salva. Para preservar suas aulas e respostas, use essa edição nos estudos.",
        };
      const rows = catalog.map((c) => ({
        user_id: context.userId,
        day_number: c.day_number,
        roman_numeral: c.roman_numeral,
        title: c.title,
        article_range: c.article_range,
        raw_markdown_text: sections.find((s) => s.day_number === c.day_number)?.text ?? "",
        status: existing?.find((e) => e.day_number === c.day_number)?.status ?? "pending",
      }));
      const { error: saveError } = await context.supabase
        .from("ctb_chapters")
        .upsert(rows, { onConflict: "user_id,day_number" });
      if (saveError) throw new Error();
      return { error: null };
    } catch (e) {
      return {
        error:
          e instanceof Error && e.message.startsWith("O texto")
            ? e.message
            : "Não foi possível atualizar o CTB. Você pode importar o texto manualmente.",
      };
    }
  });
export const saveMaterial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      title: z.string().min(1).max(200),
      category: z.string().min(1).max(80),
      text: z.string().min(50).max(500000),
    }),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("reference_materials").insert({
      user_id: context.userId,
      title: data.title,
      category: data.category,
      extracted_text: data.text,
    });
    return { error: error ? "Não foi possível salvar o material. Tente novamente." : null };
  });
export const deleteMaterial = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("reference_materials").delete().eq("id", data.id);
    return { error: error ? "Não foi possível excluir o material." : null };
  });
export const getLesson = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ day: z.number().int().min(1).max(20) }))
  .handler(async ({ data, context }) => {
    const { data: chapter, error: chapterError } = await context.supabase
      .from("ctb_chapters")
      .select("*")
      .eq("user_id", context.userId)
      .eq("day_number", data.day)
      .maybeSingle();
    if (chapterError) throw new Error("Não foi possível carregar sua aula.");
    if (!chapter) return { chapter: null, lesson: null, questions: [], answers: [] };
    // A failed read must surface as an error (with "Tentar novamente"), never as an empty quiz.
    const { data: lesson, error: lessonError } = await context.supabase
      .from("lessons")
      .select("*")
      .eq("chapter_id", chapter.id)
      .maybeSingle();
    if (lessonError) throw new Error("Não foi possível carregar sua aula.");
    if (!lesson) return { chapter, lesson: null, questions: [], answers: [] };
    const { data: questions, error: questionsError } = await context.supabase
      .from("cespe_questions")
      .select("*")
      .eq("lesson_id", lesson.id)
      .order("item_number");
    if (questionsError) throw new Error("Não foi possível carregar o simulado.");
    const { data: answers, error: answersError } = await context.supabase
      .from("question_answers")
      .select("question_id,answer")
      .in(
        "question_id",
        (questions ?? []).map((q) => q.id),
      );
    if (answersError) throw new Error("Não foi possível carregar suas respostas.");
    return { chapter, lesson, questions: questions ?? [], answers: answers ?? [] };
  });
export const generateBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ day: z.number().int().min(1).max(20) }))
  .handler(async ({ data, context }) => {
    try {
      const { data: chapter } = await context.supabase
        .from("ctb_chapters")
        .select("*")
        .eq("user_id", context.userId)
        .eq("day_number", data.day)
        .single();
      if (!chapter?.raw_markdown_text)
        return { error: "Atualize o CTB antes de gerar a aula.", done: false };
      const { currentChapterText } = await import("./quest.server");
      const consolidatedText = await currentChapterText(data.day);
      if (!sameLegalEdition(chapter.raw_markdown_text, consolidatedText))
        return {
          error:
            "O CTB consultado mudou desde sua importação. Para não misturar versões na aula salva, confira a edição consolidada antes de continuar.",
          done: false,
        };
      const batches = articleBatches(consolidatedText);
      if (!batches.length)
        return {
          error: "Nenhum artigo foi encontrado. Verifique o texto do capítulo.",
          done: false,
        };
      const { data: existing } = await context.supabase
        .from("lessons")
        .select("*")
        .eq("chapter_id", chapter.id)
        .maybeSingle();
      if (existing?.is_complete) return { error: null, done: true };
      let lesson = existing;
      if (!lesson) {
        const { data: created, error } = await context.supabase
          .from("lessons")
          .insert({
            user_id: context.userId,
            chapter_id: chapter.id,
            total_batches: batches.length,
          })
          .select()
          .single();
        if (error || !created) throw new Error();
        lesson = created;
      }
      const batch = batches[lesson.completed_batches];
      const { data: materials } = await context.supabase
        .from("reference_materials")
        .select("title,extracted_text")
        .order("created_at", { ascending: false })
        .limit(8);
      const references = (materials ?? [])
        .map((m) => `${m.title}\n${m.extracted_text.slice(0, 15000)}`)
        .join("\n\n");
      const { generateGemini } = await import("./gemini.server");
      if (batch) {
        const result = await generateGemini({
          kind: "articles",
          title: chapter.title,
          articles: batch,
          references,
          first: lesson.completed_batches === 0,
        });
        const content =
          lesson.content_markdown +
          (lesson.completed_batches === 0
            ? `# Capítulo ${chapter.roman_numeral} — ${chapter.title}\n\n${result.strategy ?? ""}\n\n`
            : "") +
          (result.articles ?? [])
            .map(
              (a) =>
                `## Art. ${a.id}\n\n### Base legal\n\n${batch.find((b) => b.id === a.id)?.text ?? ""}\n\n${a.explanation}\n\n`,
            )
            .join("") +
          serializeMindMaps(result.mindmaps ?? []);
        const { error } = await context.supabase
          .from("lessons")
          .update({ content_markdown: content, completed_batches: lesson.completed_batches + 1 })
          .eq("id", lesson.id)
          .eq("completed_batches", lesson.completed_batches);
        if (error) throw new Error();
        await context.supabase
          .from("ctb_chapters")
          .update({ status: "in_progress" })
          .eq("id", chapter.id);
        return {
          error: null,
          done: false,
          completed: lesson.completed_batches + 1,
          total: batches.length + 1,
        };
      }
      const result = await generateGemini({
        kind: "questions",
        title: chapter.title,
        articles: [],
        references,
        first: false,
        source: chapter.raw_markdown_text,
      });
      const { error: qerror } = await context.supabase.from("cespe_questions").upsert(
        (result.questions ?? []).map((q, i) => ({
          ...q,
          user_id: context.userId,
          lesson_id: lesson.id,
          item_number: i + 1,
        })),
        { onConflict: "lesson_id,item_number" },
      );
      if (qerror) throw new Error();
      const { error } = await context.supabase
        .from("lessons")
        .update(
          lessonUpdate({
            is_complete: true,
            diagrams: result.diagrams ?? [],
            roteiro_audio: result.roteiro_audio ?? "",
            generated_at: new Date().toISOString(),
          }),
        )
        .eq("id", lesson.id);
      if (error) throw new Error();
      return { error: null, done: true, completed: batches.length + 1, total: batches.length + 1 };
    } catch (e) {
      console.error("Lesson generation failed", e instanceof Error ? e.message : "unknown");
      return {
        error:
          "A aula não pôde ser gerada agora. Seus trechos já preparados foram salvos; tente continuar em instantes.",
        done: false,
      };
    }
  });
/** Opening a lesson moves its chapter from "A estudar" to "Em estudo" (never back from completed). */
export const openChapter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ day: z.number().int().min(1).max(20) }))
  .handler(async ({ data, context }) => {
    const { data: updated, error } = await context.supabase
      .from("ctb_chapters")
      .update({ status: "in_progress" })
      .eq("user_id", context.userId)
      .eq("day_number", data.day)
      .eq("status", "pending")
      .select("id");
    return {
      error: error ? "Não foi possível salvar seu progresso." : null,
      changed: !!updated?.length,
    };
  });
export const saveAnswer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ question_id: z.string().uuid(), answer: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("question_answers")
      .upsert(
        { ...data, user_id: context.userId },
        { onConflict: "user_id,question_id", ignoreDuplicates: true },
      );
    return { error: error ? "Não foi possível salvar sua resposta. Tente novamente." : null };
  });
export const completeChapter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      day: z.number().int().min(1).max(20),
      timeZone: z.string().min(1).max(64).default("America/Sao_Paulo"),
    }),
  )
  .handler(async ({ data, context }) => {
    const { data: chapter } = await context.supabase
      .from("ctb_chapters")
      .select("id,day_number")
      .eq("user_id", context.userId)
      .eq("day_number", data.day)
      .single();
    if (!chapter) return { error: "Prepare a aula antes de concluir o capítulo." };
    const { data: lesson } = await context.supabase
      .from("lessons")
      .select("is_complete")
      .eq("chapter_id", chapter.id)
      .maybeSingle();
    if (!lesson?.is_complete)
      return {
        error: "Esta aula ainda está em preparação. Tente novamente quando ela estiver disponível.",
      };
    const { error } = await context.supabase
      .from("ctb_chapters")
      .update({ status: "completed" })
      .eq("id", chapter.id);
    if (!error) {
      const { scheduleChapterReviews } = await import("./learning.server");
      await scheduleChapterReviews(context.userId, chapter, new Date(), data.timeZone);
    }
    return { error: error ? "Não foi possível salvar seu progresso." : null };
  });

export const regenerateLessonAudioScript = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ day: z.number().int().min(1).max(20) }))
  .handler(async ({ data, context }) => {
    try {
      const { data: chapter } = await context.supabase
        .from("ctb_chapters")
        .select("id,title,raw_markdown_text")
        .eq("user_id", context.userId)
        .eq("day_number", data.day)
        .maybeSingle();
      if (!chapter?.raw_markdown_text) {
        return { error: "Atualize o CTB antes de gerar o áudio da aula." };
      }
      const { data: lesson } = await context.supabase
        .from("lessons")
        .select("id,is_complete")
        .eq("chapter_id", chapter.id)
        .maybeSingle();
      if (!lesson?.is_complete) {
        return { error: "Conclua a geração da aula antes de gerar o roteiro em áudio." };
      }
      const { data: materials } = await context.supabase
        .from("reference_materials")
        .select("title,extracted_text")
        .order("created_at", { ascending: false })
        .limit(8);
      const references = (materials ?? [])
        .map((m) => `${m.title}\n${m.extracted_text.slice(0, 15000)}`)
        .join("\n\n");
      const { generateGemini } = await import("./gemini.server");
      const result = await generateGemini({
        kind: "audio_script",
        title: chapter.title,
        articles: [],
        references,
        first: false,
        source: chapter.raw_markdown_text,
      });
      const roteiro = result.roteiro_audio ?? "";
      const { error } = await context.supabase
        .from("lessons")
        .update(lessonUpdate({ roteiro_audio: roteiro, audio_url: null }))
        .eq("id", lesson.id);
      if (error) throw new Error();
      return { error: null, roteiro_audio: roteiro };
    } catch (e) {
      console.error("Audio script generation failed", e instanceof Error ? e.message : "unknown");
      return {
        error: "Não foi possível gerar o roteiro em áudio agora. Tente novamente em instantes.",
      };
    }
  });
