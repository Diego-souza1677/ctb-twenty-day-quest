import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CONTRAN_MODULES, CONTRAN_TRACK } from "./contran";
import { LAW_TRACKS, LAW_TRACK_INFO } from "./tracks";
import type { Diagram } from "./study";
import { lessonPdfFileName, type PdfLesson } from "./lesson-pdf";

const two = (n: number) => String(n).padStart(2, "0");

export const lessonPdfInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("ctb"), day: z.number().int().min(1).max(20) }),
  z.object({
    kind: z.literal("contran"),
    module: z.number().int().min(1).max(CONTRAN_MODULES.length),
  }),
  z.object({
    kind: z.literal("law"),
    track: z.enum(LAW_TRACKS),
    module: z.number().int().min(1).max(10),
  }),
]);
export type LessonPdfUnit = z.infer<typeof lessonPdfInput>;
export type LessonPdfData = { fileName: string; lesson: Omit<PdfLesson, "generatedAt"> };

function diagramsOf(value: unknown): Diagram[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (d): d is Diagram =>
      !!d &&
      typeof (d as Diagram).title === "string" &&
      Array.isArray((d as Diagram).nodes) &&
      (d as Diagram).nodes.every((n) => typeof n === "string"),
  );
}

const PREPARING = "Esta aula ainda está em preparação.";

/**
 * Everything the "Baixar aula em PDF" button prints, read for the signed-in student only: the CTB
 * lesson and its simulado through the student's own RLS-scoped rows, the track modules from the
 * public catalog. A lesson still in preparation is refused, so its PDF cannot be produced.
 * Official Cebraspe items are added in the browser from the official-practice read.
 */
export const getLessonPdf = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(lessonPdfInput)
  .handler(async ({ data, context }): Promise<LessonPdfData | { error: string }> => {
    if (data.kind === "ctb") {
      const { data: chapter, error } = await context.supabase
        .from("ctb_chapters")
        .select("id,roman_numeral,title,article_range")
        .eq("user_id", context.userId)
        .eq("day_number", data.day)
        .maybeSingle();
      if (error) throw new Error("Não foi possível carregar sua aula.");
      if (!chapter) return { error: PREPARING };
      const { data: lesson, error: lessonError } = await context.supabase
        .from("lessons")
        .select("id,content_markdown,diagrams,is_complete")
        .eq("chapter_id", chapter.id)
        .maybeSingle();
      if (lessonError) throw new Error("Não foi possível carregar sua aula.");
      if (!lesson?.is_complete || !lesson.content_markdown) return { error: PREPARING };
      const { data: questions, error: questionsError } = await context.supabase
        .from("cespe_questions")
        .select("item_number,statement,is_correct,legal_basis,detailed_explanation")
        .eq("lesson_id", lesson.id)
        .order("item_number");
      if (questionsError) throw new Error("Não foi possível carregar o simulado.");
      return {
        fileName: lessonPdfFileName({ kind: "ctb", day: data.day, title: chapter.title }),
        lesson: {
          trackLabel: "CTB · Lei nº 9.503/1997",
          unitLabel: `Dia ${two(data.day)} · Capítulo ${chapter.roman_numeral}`,
          title: chapter.title,
          reference: chapter.article_range,
          markdown: lesson.content_markdown,
          diagrams: diagramsOf(lesson.diagrams),
          questions: (questions ?? []).map((q) => ({
            label: `Questão ${q.item_number}`,
            statement: q.statement,
            correct: q.is_correct,
            legalBasis: q.legal_basis,
            explanation: q.detailed_explanation,
          })),
        },
      };
    }
    // track_lessons is not in the generated types yet, so this read is untyped.
    const track = data.kind === "contran" ? CONTRAN_TRACK : data.track;
    const { data: row, error } = await (context.supabase as unknown as SupabaseClient)
      .from("track_lessons")
      .select("title,resolutions,content_markdown,diagrams,is_complete")
      .eq("track", track)
      .eq("module_number", data.module)
      .eq("is_complete", true)
      .maybeSingle();
    if (error) throw new Error("Não foi possível carregar este módulo.");
    const lesson = row as {
      title: string;
      resolutions: string;
      content_markdown: string;
      diagrams: unknown;
    } | null;
    if (!lesson?.content_markdown) return { error: PREPARING };
    const info = data.kind === "law" ? LAW_TRACK_INFO[data.track] : null;
    return {
      fileName: info
        ? lessonPdfFileName({
            kind: "law",
            trackSlug: info.slug,
            module: data.module,
            title: lesson.title,
          })
        : lessonPdfFileName({ kind: "contran", module: data.module, title: lesson.title }),
      lesson: {
        trackLabel: info ? info.title : "Resoluções CONTRAN",
        unitLabel: `Módulo ${two(data.module)}`,
        title: lesson.title,
        reference: lesson.resolutions,
        markdown: lesson.content_markdown,
        diagrams: diagramsOf(lesson.diagrams),
        questions: [],
      },
    };
  });
