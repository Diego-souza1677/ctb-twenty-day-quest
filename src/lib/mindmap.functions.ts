import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { articleBatches } from "./study";
import { lessonMaps, serializeMindMaps, lessonArticleContext, lessonTextOnly } from "./mindmap";
import { sameLegalEdition } from "./quest";

/** Add missing maps to old lessons, one batch per call, preserving text and quiz progress. */
export const prepareLessonMaps = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ day: z.number().int().min(1).max(20) }))
  .handler(async ({ data, context }) => {
    try {
      const { data: chapter } = await context.supabase
        .from("ctb_chapters")
        .select("id,title,raw_markdown_text")
        .eq("user_id", context.userId)
        .eq("day_number", data.day)
        .single();
      if (!chapter) return { error: "Importe o CTB primeiro.", done: false };
      const { data: lesson } = await context.supabase
        .from("lessons")
        .select("id,content_markdown,is_complete")
        .eq("chapter_id", chapter.id)
        .eq("user_id", context.userId)
        .single();
      if (!lesson?.is_complete)
        return { error: "Conclua a preparação da aula primeiro.", done: false };
      const { currentChapterText } = await import("./quest.server");
      const source = await currentChapterText(data.day);
      if (!sameLegalEdition(chapter.raw_markdown_text, source))
        return {
          error: "O CTB mudou desde a importação. Confira a edição antes de preparar novos mapas.",
          done: false,
        };
      const covered = new Set(
        lessonMaps(lesson.content_markdown).filter((m) => m.version === 2 && m.quality).flatMap((m) => m.article_ids ?? []),
      );
      const batch = articleBatches(source)
        .map((b) => b.filter((a) => !covered.has(a.id)))
        .find((b) => b.length > 0);
      if (!batch) return { error: null, done: true };
      const explanation = lessonArticleContext(lesson.content_markdown, batch.map((a) => a.id)) || lessonTextOnly(lesson.content_markdown);
      const { generateGemini } = await import("./gemini.server");
      const result = await generateGemini({
        kind: "mindmaps",
        title: chapter.title,
        articles: batch,
        references: "",
        first: false,
        lesson: explanation,
      });
      const { data: saved, error } = await context.supabase
        .from("lessons")
        .update({
          content_markdown: lesson.content_markdown + serializeMindMaps(result.mindmaps ?? []),
        })
        .eq("id", lesson.id)
        .eq("user_id", context.userId)
        .eq("content_markdown", lesson.content_markdown)
        .select("id");
      if (error) throw new Error("Map save failed");
      if (!saved?.length) return { error: null, done: false };
      return { error: null, done: false };
    } catch {
      return {
        error: "O mapa não passou na conferência de conteúdo, português ou referências. Os materiais anteriores foram preservados.",
        done: false,
      };
    }
  });

export const getMindMapIllustrations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ lessonId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { listIllustrations } = await import("./mindmap.server");
    return listIllustrations(context.userId, data.lessonId);
  });
export const generateMindMapIllustration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ lessonId: z.string().uuid(), mapIndex: z.number().int().min(0).max(299) }),
  )
  .handler(async ({ data, context }) => {
    const { createIllustration } = await import("./mindmap.server");
    return createIllustration(context.userId, data.lessonId, data.mapIndex);
  });
