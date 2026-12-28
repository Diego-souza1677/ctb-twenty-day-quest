import { describe, expect, it } from "vitest";
import { buildLessonPdf, lessonPdfFileName, pdfText, type PdfLesson } from "@/lib/lesson-pdf";

describe("lessonPdfFileName", () => {
  it("names each track with its unit number and the lesson title", () => {
    expect(
      lessonPdfFileName({ kind: "ctb", day: 2, title: "Do Sistema Nacional de Trânsito" }),
    ).toBe("serei-prf-ctb-dia-02-sistema-nacional-de-transito.pdf");
    expect(
      lessonPdfFileName({ kind: "contran", module: 1, title: "Fiscalização de alcoolemia" }),
    ).toBe("serei-prf-resolucoes-contran-modulo-01-fiscalizacao-de-alcoolemia.pdf");
    expect(
      lessonPdfFileName({
        kind: "law",
        trackSlug: "administrativo",
        module: 1,
        title: "Processo Administrativo Federal",
      }),
    ).toBe("serei-prf-direito-administrativo-modulo-01-processo-administrativo-federal.pdf");
  });
});

describe("pdfText", () => {
  it("swaps glyphs the PDF font lacks and drops emoji", () => {
    expect(pdfText("Multa → retenção ✓ 🚓 ok")).toBe("Multa » retenção • ok");
    expect(pdfText("art. 20, § 1º – ação")).toBe("art. 20, § 1º – ação");
  });
});

describe("buildLessonPdf", () => {
  const lesson: PdfLesson = {
    trackLabel: "CTB · Lei nº 9.503/1997",
    unitLabel: "Dia 02 · Capítulo II",
    title: "Do Sistema Nacional de Trânsito",
    reference: "Arts. 5º a 25-A",
    markdown: "# Título\n\n## Raio-X\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\nTexto **forte**.",
    diagrams: [{ title: "Fluxo", nodes: ["Um", "Dois"] }],
    questions: [
      {
        label: "Questão 1",
        statement: "O CONTRAN é órgão máximo normativo.",
        correct: true,
        legalBasis: "Art. 7º, I",
        explanation: "Certo.",
      },
    ],
    generatedAt: new Date("2026-12-28T12:00:00Z"),
  };
  it("is an A4 document with a cover, the lesson, the quiz and the key on its own page", () => {
    const doc = buildLessonPdf(lesson);
    const json = JSON.stringify(doc.content);
    expect(doc["pageSize"]).toBe("A4");
    expect(json).toContain("SEREI-PRF");
    expect(json).toContain("Gerado em 28/12/2026");
    expect(json).toContain("Raio-X");
    expect(json).toContain('"headerRows":1');
    expect(json).toContain("Simulado · Certo ou Errado");
    expect(json).toContain("Gabarito comentado");
    expect(json).not.toContain('"text":"Título"');
    const footer = doc["footer"] as (page: number, pages: number) => unknown;
    expect(footer(1, 9)).toBeNull();
    expect(JSON.stringify(footer(3, 9))).toContain("Página 3 de 9");
  });
  it("leaves the quiz out when the lesson has none", () => {
    const json = JSON.stringify(buildLessonPdf({ ...lesson, questions: [] }).content);
    expect(json).not.toContain("Gabarito comentado");
  });
});
