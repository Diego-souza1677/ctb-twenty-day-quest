import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Download, LoaderCircle, RotateCcw } from "lucide-react";
import { getLessonPdf, type LessonPdfUnit } from "@/lib/lesson-pdf.functions";
import { downloadLessonPdf } from "@/lib/lesson-pdf-download";
import type { PdfQuestion } from "@/lib/lesson-pdf";
import { useStudy } from "./study-provider";

/**
 * "Baixar aula em PDF": one click builds the A4 handout in the browser and saves the file. The
 * lesson comes from an authenticated read; visitors are sent to sign in. Render it only for a
 * published lesson: pages hide it while the lesson is in preparation.
 */
export function LessonPdfButton({
  unit,
  extraQuestions,
}: {
  unit: LessonPdfUnit;
  /** CTB: official Cebraspe items with their keys, printed before the platform's own items. */
  extraQuestions?: () => Promise<PdfQuestion[]>;
}) {
  const { session, signIn } = useStudy();
  const read = useServerFn(getLessonPdf);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function download() {
    if (!session) {
      signIn();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await read({ data: unit });
      if ("error" in data) {
        setError(data.error);
        return;
      }
      const extra = extraQuestions ? await extraQuestions() : [];
      await downloadLessonPdf(
        {
          ...data.lesson,
          questions: [...extra, ...data.lesson.questions],
          generatedAt: new Date(),
        },
        data.fileName,
      );
    } catch (e) {
      setError(
        e instanceof Error && e.message.startsWith("Não foi possível")
          ? e.message
          : "Não foi possível gerar o PDF. Verifique sua conexão e tente de novo.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="lesson-pdf">
      <button
        type="button"
        className="button secondary lesson-pdf-button"
        disabled={busy}
        aria-busy={busy}
        onClick={download}
      >
        {busy ? <LoaderCircle className="spinner" size={15} /> : <Download size={15} />}
        {busy ? "Gerando PDF..." : "Baixar aula em PDF"}
      </button>
      {error && (
        <div className="lesson-pdf-error" role="alert">
          <span>{error}</span>
          <button type="button" className="button secondary" onClick={download}>
            <RotateCcw size={13} /> Tentar de novo
          </button>
        </div>
      )}
    </div>
  );
}
