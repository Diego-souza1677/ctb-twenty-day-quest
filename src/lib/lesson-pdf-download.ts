import { createClientOnlyFn } from "@tanstack/react-start";
import { buildLessonPdf, type PdfLesson } from "./lesson-pdf";

type PdfMake = {
  addVirtualFileSystem: (vfs: Record<string, string>) => void;
  createPdf: (doc: unknown) => { download: (fileName: string) => Promise<void> };
};

let loaded: Promise<PdfMake> | null = null;

/** pdfmake and its Roboto fonts (about 1.5 MB) load on the first click only, never on the server. */
function loadPdfMake() {
  loaded ??= Promise.all([
    import("pdfmake/build/pdfmake.min.js"),
    import("pdfmake/build/vfs_fonts.js"),
  ]).then(([pdfMakeModule, fontsModule]) => {
    const pdfMake = ((pdfMakeModule as { default?: PdfMake }).default ?? pdfMakeModule) as PdfMake;
    const vfs = ((fontsModule as { default?: Record<string, string> }).default ??
      fontsModule) as Record<string, string>;
    pdfMake.addVirtualFileSystem(vfs);
    return pdfMake;
  });
  loaded.catch(() => {
    loaded = null;
  });
  return loaded;
}

/** Builds the lesson PDF in the browser and saves it straight to disk (no print dialog). */
export const downloadLessonPdf = createClientOnlyFn(async (lesson: PdfLesson, fileName: string) => {
  const pdfMake = await loadPdfMake();
  await pdfMake.createPdf(buildLessonPdf(lesson)).download(fileName);
});
