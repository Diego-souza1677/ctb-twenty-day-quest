import { describe, it, expect } from "vitest";
import {
  officialItemSchema,
  isTrueFalse,
  safeImageUrl,
  filterIdentity,
  questFilters,
  practiceCount,
  recentExam,
  RECENT_EXAM_YEARS,
  validateLegislativeReview,
  reviewLabel,
  sameLegalEdition,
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

describe("recent exams and legislative audits", () => {
  it("only accepts the requested recent years and the matching Cebraspe exam", () => {
    const item = officialItemSchema.parse({
      id: "1",
      numero: 1,
      enunciado: "Regra",
      classificacao: { materia: "CTB", assunto: "Regra" },
      provas: [{ ano: "2024", banca: "CESPE CEBRASPE", alternative_type: "CERTO_ERRADO" }],
    });
    expect(RECENT_EXAM_YEARS).toEqual(["2026", "2025", "2024"]);
    expect(recentExam(item, "2024")).toBe(true);
    expect(recentExam(item, "2025")).toBe(false);
    expect(recentExam({ ...item, provas: [{ ...item.provas[0]!, ano: "2019" }] }, "2019")).toBe(
      false,
    );
  });
  it("stores at least four detailed lines and flags grounded outdated findings", () => {
    const review = {
      legal_basis: "Art. 1º, § 2º do CTB",
      commentary_lines: [
        "A regra atual está expressa no artigo citado do CTB.",
        "O enunciado deve ser comparado à regra legal fornecida.",
        "O gabarito oficial foi mantido como dado histórico da prova.",
        "A alteração comprovada exige atenção antes de estudar o item.",
      ],
      status: "outdated",
      legislative_status_note: "A regra da prova diverge do texto legal consultado.",
      source_quotes: ["O trânsito em condições seguras é um direito de todos."],
    };
    const saved = validateLegislativeReview(
      review,
      "Art. 1º O trânsito em condições seguras é um direito de todos.",
    );
    expect(saved.is_outdated).toBe(true);
    expect(saved.ai_explanation.split("\n\n")).toHaveLength(4);
    expect(saved.legal_basis).toBe(review.legal_basis);
    expect(() =>
      validateLegislativeReview(
        { ...review, commentary_lines: review.commentary_lines.slice(0, 3) },
        "texto",
      ),
    ).toThrow();
    expect(() => validateLegislativeReview(review, "Outro artigo sem a citação")).toThrow();
  });
  it("does not certify unsupported or pending legislative conclusions", () => {
    expect(reviewLabel("pending", false)).toBe("Revisão legislativa pendente");
    expect(reviewLabel("unverified", false)).toBe("Vigência não confirmada");
    expect(reviewLabel("current", false)).toContain("revisão por IA");
    expect(reviewLabel("outdated", true)).toContain("desatualizada");
  });
  it("keeps separate pagination positions for each exam year", () => {
    const f = questFilters.parse({ day: 1 });
    expect(filterIdentity(f, "1", "2026")).not.toBe(filterIdentity(f, "1", "2025"));
    expect(filterIdentity(f, "1", "2024")).not.toBe(filterIdentity(f, "1"));
  });
});

it("stops lesson continuation rather than mixing different legal editions", () => {
  expect(sameLegalEdition("Art. 1 Regra anterior", "Art. 1 Regra nova")).toBe(false);
  expect(sameLegalEdition("Art. 1 Regra vigente", "Art. 1 Regra vigente")).toBe(true);
});
