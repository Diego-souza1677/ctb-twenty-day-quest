import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { sameLegalEdition } from "./quest";
import { articleBatches, CHAPTER_COLUMNS, lessonUpdate } from "./study";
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
    .select(CHAPTER_COLUMNS)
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
    // All reads in parallel; the chapter rows leave out the raw CTB text the screens never use.
    const [locked, chapters, lessons, questions, answers, officialQuestions, officialAnswers] =
      await Promise.all([
        lockedQuestionIds(context.userId),
        context.supabase
          .from("ctb_chapters")
          .select(CHAPTER_COLUMNS)
          .eq("user_id", context.userId)
          .order("day_number"),
        context.supabase
          .from("lessons")
          .select("id,chapter_id,is_complete,completed_batches,total_batches,generated_at")
          .order("generated_at", { ascending: false })
          .limit(20),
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
      [chapters, lessons, questions, answers, officialQuestions, officialAnswers].some(
        (r) => r.error,
      )
    )
      throw new Error("Não foi possível carregar seus estudos. Tente novamente.");
    return {
      chapters: chapters.data ?? [],
      lessons: lessons.data ?? [],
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
/**
 * The CTB podcast of every day, read from the same lessons.audio_url getLesson serves (with its
 * ?v= cache version), for the audio-only playlist. Days without a lesson or MP3 come back null.
 */
export const getCtbAudios = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: chapters, error: chaptersError } = await context.supabase
      .from("ctb_chapters")
      .select("id,day_number")
      .eq("user_id", context.userId)
      .order("day_number");
    if (chaptersError) throw new Error("Não foi possível carregar os áudios.");
    const ids = (chapters ?? []).map((c) => c.id);
    const { data: lessons, error: lessonsError } = ids.length
      ? await context.supabase.from("lessons").select("chapter_id,audio_url").in("chapter_id", ids)
      : { data: [], error: null };
    if (lessonsError) throw new Error("Não foi possível carregar os áudios.");
    return (chapters ?? []).map((c) => ({
      day: c.day_number,
      audioUrl: lessons?.find((l) => l.chapter_id === c.id)?.audio_url?.trim() || null,
    }));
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
        // Preparing content is not study activity: the chapter keeps its status.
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
/**
 * "A estudar" becomes "Em estudo" only after real activity in the lesson: one minute of audio,
 * an answered question or a quarter of the handout read. Opening the page changes nothing, and
 * only the completion button sets "Concluído".
 */
export const startChapter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      day: z.number().int().min(1).max(20),
      activity: z.enum(["audio", "answer", "reading"]),
    }),
  )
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
