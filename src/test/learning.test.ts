import { describe, it, expect } from "vitest";
import {
  classify,
  levelFromDifficulty,
  scheduleReviews,
  reviewBucket,
  diagnose,
  extractReviewPoints,
  extractReviewSections,
} from "@/lib/learning";
describe("question bank, diagnosis and reviews", () => {
  it("maps Quest difficulty 1–5 to three levels", () => {
    expect(levelFromDifficulty(1)).toBe("facil");
    expect(levelFromDifficulty(2)).toBe("facil");
    expect(levelFromDifficulty(3)).toBe("medio");
    expect(levelFromDifficulty(5)).toBe("dificil");
    expect(levelFromDifficulty(null)).toBeNull();
  });
  it("classifies accuracy with the requested bands", () => {
    expect(classify(39)).toBe("Iniciante");
    expect(classify(40)).toBe("Em desenvolvimento");
    expect(classify(60)).toBe("Intermediário");
    expect(classify(80)).toBe("Avançado");
    expect(classify(89)).toBe("Avançado");
    expect(classify(90)).toBe("Excelente");
  });
  it("schedules reviews 24 hours, 7 days and 15 days after study", () => {
    const s = scheduleReviews(new Date("2026-01-05T12:00:00Z"));
    expect(s.map((r) => r.due_at)).toEqual([
      "2026-01-06T12:00:00.000Z",
      "2026-01-12T12:00:00.000Z",
      "2026-01-20T12:00:00.000Z",
    ]);
  });
  it("decides today using the student's time zone", () => {
    const now = new Date("2026-01-06T02:00:00Z"); // 23:00 on Jan 5 in São Paulo
    expect(reviewBucket("2026-01-06T01:00:00Z", null, now, "America/Sao_Paulo")).toBe("today");
    expect(reviewBucket("2026-01-06T12:00:00Z", null, now, "America/Sao_Paulo")).toBe("upcoming");
    expect(reviewBucket("2026-01-06T12:00:00Z", null, now, "UTC")).toBe("today");
    expect(reviewBucket("2026-01-01T12:00:00Z", null, now, "UTC")).toBe("overdue");
  });
  it("keeps every attempt and flags weak subjects", () => {
    const d = diagnose([
      { chapter: 1, subject: "A", correct: true, at: "2026-01-05T12:00:00Z" },
      { chapter: 1, subject: "A", correct: false, at: "2026-01-06T12:00:00Z" },
      { chapter: 2, subject: "B", correct: false, at: "2026-01-06T12:00:00Z" },
    ]);
    expect(d).toMatchObject({ total: 3, correct: 1, wrong: 2, accuracy: 33, level: "Iniciante" });
    expect(d.weakest[0]?.name).toBe("B");
    expect(d.history.at(-1)?.cumulative).toBe(33);
  });
  it("keeps the bold of lines that start with it", () => {
    const p = extractReviewPoints("## Base legal\n**CTB, Art. 1º:** vias terrestres.");
    expect(p.rules).toEqual(["**CTB, Art. 1º:** vias terrestres."]);
  });
  it("reads the review from the lesson summary sections", () => {
    const lesson = [
      "# Capítulo I — Disposições",
      "## Raio-X Estratégico e Alerta da Banca (Cebraspe/CESPE)\n\nA banca cobra o **Art. 1º**.",
      "## Base Legal Destacada (CTB + Resoluções CONTRAN)\n\nTexto da lei.",
      "## Atenção CESPE — Radar de Pegadinhas\n\n1. Troca de **objetiva** por subjetiva.",
      "## Síntese Relâmpago\n\n- Praias abertas são vias terrestres.",
    ].join("\n\n");
    expect(extractReviewSections(lesson)).toEqual({
      overview: "A banca cobra o **Art. 1º**.",
      summary: "- Praias abertas são vias terrestres.",
      traps: "1. Troca de **objetiva** por subjetiva.",
    });
    expect(extractReviewSections("## Regra Traduzida\nRegra X")).toEqual({
      overview: "",
      summary: "",
      traps: "",
    });
  });
  it("extracts CEBRASPE traps from lessons", () => {
    const p = extractReviewPoints(
      "### Atenção CESPE\n- Troca de prazo\n### Regra Traduzida\nRegra X",
    );
    expect(p.traps).toEqual(["Troca de prazo"]);
    expect(p.rules).toEqual(["Regra X"]);
  });
});
