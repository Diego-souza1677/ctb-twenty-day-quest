import { describe, expect, it } from "vitest";
import {
  canFinishHybrid,
  checkedChapterSource,
  hideBankKey,
  missingQuestions,
  originLabel,
  validateGenerated,
} from "@/lib/hybrid";
import { diagnose } from "@/lib/learning";
const source =
  "Art. 1º O trânsito em condições seguras é um direito de todos e dever dos órgãos de trânsito.\n§ 2º Cabe aos órgãos assegurar esse direito.\nArt. 2º São vias terrestres as ruas, avenidas e rodovias.";
const item = {
  statement: "O trânsito em condições seguras é direito de todos, conforme a disciplina do CTB.",
  is_correct: true,
  legal_basis: "Art. 1º, § 2º do CTB",
  detailed_explanation: [
    "A regra assegura o direito de todos ao trânsito seguro e impõe aos órgãos o respectivo dever.",
    "A aplicação prática exige que os órgãos adotem as medidas necessárias para assegurar esse direito.",
    "A pegadinha seria restringir o direito a apenas alguns usuários, contrariando a regra do artigo.",
    "Portanto o julgamento é certo, pois a afirmação corresponde à regra fornecida para o estudo.",
  ].join("\n\n"),
  article_ids: ["1"],
  source_quotes: [
    "O trânsito em condições seguras é um direito de todos e dever dos órgãos de trânsito.",
  ],
  level: "facil",
  subject: "Capítulo I",
};
describe("hybrid composition", () => {
  it.each([
    [20, 0],
    [15, 5],
    [10, 10],
    [0, 20],
  ])("uses %i official questions and generates only %i", (official, generated) => {
    expect(missingQuestions(official)).toBe(generated);
    expect(official + missingQuestions(official)).toBe(20);
  });
  it("never requests extras after twenty official items", () =>
    expect(missingQuestions(25)).toBe(0));
  it("requires all twenty answers before finishing", () => {
    expect(canFinishHybrid(20, 19)).toBe(false);
    expect(canFinishHybrid(15, 15)).toBe(false);
    expect(canFinishHybrid(20, 20)).toBe(true);
  });
  it("keeps sources unmistakably different", () => {
    expect(originLabel("official")).toBe("Oficial — CEBRASPE");
    expect(originLabel("generated")).toBe("Inédita — Estilo CEBRASPE");
  });
  it("removes legal evidence as well as the key while solving", () => {
    const hidden = hideBankKey({
      gabarito: "C",
      ai_explanation: "Answer",
      legal_basis: "Art. 1",
      legislative_status_note: "Answer",
      source_quotes: ["Answer"],
      source_hash: "hash",
      source_checked_at: "date",
    });
    expect(hidden).toEqual({
      gabarito: null,
      ai_explanation: null,
      legal_basis: null,
      legislative_status_note: null,
      source_quotes: [],
      source_hash: null,
      source_checked_at: null,
    });
  });
});
describe("grounded generated questions", () => {
  const validate = (q: unknown, official = source, previous: string[] = []) =>
    validateGenerated(q, source, official, "Capítulo I", "facil", previous);
  it("accepts a chapter-grounded item with four paragraphs", () =>
    expect(validate(item).is_correct).toBe(true));
  it("rejects nonexistent articles", () =>
    expect(() =>
      validate({ ...item, legal_basis: "Art. 99 do CTB", article_ids: ["99"] }),
    ).toThrow());
  it("rejects unsupported paragraph references", () =>
    expect(() => validate({ ...item, legal_basis: "Art. 1º, § 9º do CTB" })).toThrow());
  it("rejects quotes absent from the official source", () =>
    expect(() => validate(item, "Art. 1º Outro texto.")).toThrow());
  it("rejects the wrong subject", () =>
    expect(() => validate({ ...item, subject: "Capítulo II" })).toThrow());
  it("rejects the wrong difficulty", () =>
    expect(() => validate({ ...item, level: "dificil" })).toThrow());
  it("rejects duplicated statements", () =>
    expect(() => validate(item, source, [item.statement])).toThrow());
  it("rejects truncated commentary", () =>
    expect(() => validate({ ...item, detailed_explanation: "x".repeat(300) })).toThrow());
  it("rejects a revoked rule as supporting evidence", () =>
    expect(() =>
      validate({ ...item, source_quotes: ["Art. 1º Regra revogada sem vigência atual."] }),
    ).toThrow());
});
it("separates source scores without removing historical attempts", () => {
  const data = diagnose([
    { chapter: 1, subject: "A", origin: "official", correct: true, at: "2026-12-01T12:00:00Z" },
    { chapter: 1, subject: "A", origin: "generated", correct: false, at: "2026-12-02T12:00:00Z" },
  ]);
  expect(data).toMatchObject({ total: 2, correct: 1, accuracy: 50 });
  expect(data.byOrigin).toEqual([
    { name: "official", total: 1, correct: 1, accuracy: 100 },
    { name: "generated", total: 1, correct: 0, accuracy: 0 },
  ]);
  expect(data.history).toHaveLength(2);
});

it("stops rather than mixing different saved and official legal editions", () => {
  expect(checkedChapterSource(source, source)).toContain("Art. 1º");
  expect(() =>
    checkedChapterSource(source, source.replace("direito de todos", "direito de alguns")),
  ).toThrow("diverge");
});
