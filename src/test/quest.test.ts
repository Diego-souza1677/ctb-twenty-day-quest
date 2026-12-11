import { describe, it, expect } from "vitest";
import {
  officialItemSchema,
  isTrueFalse,
  safeImageUrl,
  filterIdentity,
  questFilters,
  practiceCount,
} from "@/lib/quest";
import { safeOfficialHtml } from "@/lib/quest.server";
import { scoreAnswers } from "@/lib/study";
describe("official exam practice rules", () => {
  it("only accepts non-annulled true/false items", () => {
    const item = officialItemSchema.parse({
      id: "official-1",
      numero: "1",
      enunciado: "Regra de trânsito",
      classificacao: { materia: "CTB", assunto: "Trânsito" },
      provas: [{ ano: 2021, alternative_type: "CERTO_ERRADO" }],
    });
    expect(isTrueFalse(item)).toBe(true);
    expect(isTrueFalse({ ...item, anulada: true })).toBe(false);
    expect(isTrueFalse({ ...item, provas: [], alternativas: [] })).toBe(false);
  });
  it("keeps useful markup while removing executable HTML and attributes", () => {
    expect(
      safeOfficialHtml(
        '<p onclick="steal()">Julgue <strong>o item</strong><script>steal()</script><img src=x onerror=steal()><a href="javascript:steal()">lei</a></p>',
      ),
    ).toBe("<p>Julgue <strong>o item</strong>lei</p>");
  });
  it("rejects unsafe attachment schemes", () => {
    expect(safeImageUrl("javascript:alert(1)")).toBeNull();
    expect(safeImageUrl("data:image/svg+xml,test")).toBeNull();
    expect(safeImageUrl("https://example.org/item.png")).toBe("https://example.org/item.png");
  });
  it("separates cursors whenever chapter, subject, category or PRF filter changes", () => {
    const f = questFilters.parse({ day: 1 });
    const base = filterIdentity(f, "chapter-1");
    expect(filterIdentity({ ...f, assunto: "Capítulo II" }, "chapter-1")).not.toBe(base);
    expect(filterIdentity({ ...f, prf: true }, "chapter-1")).not.toBe(base);
    expect(filterIdentity(f, "chapter-2")).not.toBe(base);
    expect(filterIdentity({ ...f, materia: "Legislação de Trânsito e CTB" }, "chapter-1")).not.toBe(
      base,
    );
  });
  it("combines official questions with 15 generated practice items", () => {
    expect(practiceCount(10, 15)).toBe(25);
    expect(practiceCount(0, 15)).toBe(15);
  });
  it("counts saved official Errado responses correctly alongside generated items", () => {
    expect(
      scoreAnswers(
        [
          { id: "official", is_correct: false },
          { id: "generated", is_correct: true },
        ],
        [
          { question_id: "official", answer: false },
          { question_id: "generated", answer: false },
        ],
      ),
    ).toEqual({ answered: 2, correct: 1, accuracy: 50 });
  });
});
