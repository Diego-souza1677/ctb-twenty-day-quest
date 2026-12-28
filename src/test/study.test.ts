import { describe, it, expect } from "vitest";
import {
  splitChapters,
  splitArticles,
  articleBatches,
  scoreAnswers,
  studyDay,
  ROMANS,
  normalizeLessonMarkdown,
  sanitizeAudioScript,
  estimateAudioDurationSeconds,
  parsePodcastScript,
  normalizeAudioScript,
  stripPodcastTags,
  extractBankFocus,
} from "@/lib/study";
describe("CTB study rules", () => {
  it("restores comparison-table rows without changing ordinary legal text", () => {
    expect(
      normalizeLessonMarkdown("| Competência | Órgão | |---|---| | Fiscalização | PRF |"),
    ).toBe("| Competência | Órgão |\n|---|---|\n| Fiscalização | PRF |");
    expect(normalizeLessonMarkdown("A regra | a exceção não é uma tabela.")).toBe(
      "A regra | a exceção não é uma tabela.",
    );
  });
  it("maps all 20 main chapters in sequence and retains supplementary chapters", () => {
    const source = ROMANS.map(
      (roman, i) =>
        `#### CAPÍTULO ${roman} — Título\n**Art. ${i + 1}º** Regra.\n${roman === "III" ? "#### CAPÍTULO III-A — Profissionais\n**Art. 67-A.** Regra suplementar.\n" : ""}`,
    ).join("\n");
    const chapters = splitChapters(source);
    expect(chapters).toHaveLength(20);
    expect(chapters[2]?.text).toContain("CAPÍTULO III-A");
    expect(chapters[3]?.day_number).toBe(4);
    expect(chapters[19]?.day_number).toBe(20);
  });
  it("rejects incomplete law text instead of silently omitting chapters", () => {
    expect(() => splitChapters("CAPÍTULO I\nArt. 1º Regra.")).toThrow("I a XX");
  });
  it("keeps every paragraph and inciso with its article and batches five articles sequentially", () => {
    const text = Array.from(
      { length: 12 },
      (_, i) =>
        `**Art. ${i + 1}.** Regra ${i + 1}\n**§ 1º** Parágrafo ${i + 1}\nI — Inciso ${i + 1}`,
    ).join("\n");
    expect(splitArticles(text)[0]?.text).toContain("I — Inciso 1");
    expect(articleBatches(text).map((b) => b.length)).toEqual([5, 5, 2]);
    expect(
      articleBatches(text)
        .flat()
        .map((a) => a.id),
    ).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 1)));
  });
  it("preserves letter-suffixed articles", () => {
    expect(splitArticles("**Art. 67-A.** Norma\n**Art. 67-B.** Regra").map((a) => a.id)).toEqual([
      "67-A",
      "67-B",
    ]);
  });
  it("reads the suffix after an ordinal, as in Art. 7º-A", () => {
    expect(splitArticles("**Art. 7º** Regra\n**Art. 7º-A** Convênio").map((a) => a.id)).toEqual([
      "7",
      "7-A",
    ]);
  });
  it("counts false answers, compares against the legal key and never counts unanswered questions", () => {
    expect(
      scoreAnswers(
        [
          { id: "1", is_correct: true },
          { id: "2", is_correct: false },
          { id: "3", is_correct: true },
        ],
        [
          { question_id: "1", answer: false },
          { question_id: "2", answer: false },
        ],
      ),
    ).toEqual({ answered: 2, correct: 1, accuracy: 50 });
  });
  it("uses Monday through Friday over four weeks", () => {
    expect(studyDay(1)).toEqual({ week: 1, weekday: "Segunda-feira" });
    expect(studyDay(5)).toEqual({ week: 1, weekday: "Sexta-feira" });
    expect(studyDay(6)).toEqual({ week: 2, weekday: "Segunda-feira" });
    expect(studyDay(20)).toEqual({ week: 4, weekday: "Sexta-feira" });
  });
  it("strips markdown, tables and asterisks from audio scripts and estimates duration", () => {
    const raw =
      "## Resumo\n**Atenção** futuro PRF!\n| Col | Val |\n|---|---|\nRegra principal do artigo primeiro.";
    expect(sanitizeAudioScript(raw)).toBe(
      "Resumo\nAtenção futuro PRF!\nRegra principal do artigo primeiro.",
    );
    expect(estimateAudioDurationSeconds("")).toBe(0);
    expect(estimateAudioDurationSeconds(Array(280).fill("palavra").join(" "))).toBe(120);
  });
  it("splits podcast scripts into speaker turns without reading the tags", () => {
    const script =
      "[PROF]: Fala, futuro PRF!\n[ALUNO]: E a pegadinha? [PROF]: Responsabilidade objetiva.";
    expect(parsePodcastScript(script)).toEqual([
      { speaker: "prof", text: "Fala, futuro PRF!" },
      { speaker: "aluno", text: "E a pegadinha?" },
      { speaker: "prof", text: "Responsabilidade objetiva." },
    ]);
    expect(normalizeAudioScript(script)).toBe(
      "[PROF]: Fala, futuro PRF!\n[ALUNO]: E a pegadinha?\n[PROF]: Responsabilidade objetiva.",
    );
    expect(stripPodcastTags(script)).not.toMatch(/\[|\]/);
    expect(estimateAudioDurationSeconds("[PROF]: " + Array(280).fill("palavra").join(" "))).toBe(
      120,
    );
  });
  it("keeps legacy narrated scripts as a single professor turn", () => {
    expect(parsePodcastScript("Texto corrido.\nSem tags.")).toEqual([
      { speaker: "prof", text: "Texto corrido. Sem tags." },
    ]);
    expect(normalizeAudioScript("Texto corrido.")).toBe("Texto corrido.");
  });
  it("extracts the highlighted legal basis without changing its article text", () => {
    const legalText = "**CTB, Art. 1º:** Regra.\n- **§ 1º** Exceção.";
    const source = [
      "# Capítulo I",
      "## Raio-X Estratégico",
      "Visão geral.",
      "## Base Legal Destacada (CTB + Resoluções CONTRAN)",
      legalText,
      "## Explicação Esquematizada",
      "Artigo por artigo.",
      "## Síntese Relâmpago",
      "Resumo.",
      ':::mindmap\n{"map":true}\n:::',
    ].join("\n\n");
    const result = extractBankFocus(source);
    expect(result.bankFocus).toBe(legalText);
    expect(result.content).not.toContain("Base Legal Destacada");
    expect(result.content).not.toContain(legalText);
    expect(result.content.indexOf("Explicação Esquematizada")).toBeLessThan(
      result.content.indexOf("Síntese Relâmpago"),
    );
    expect(result.content.endsWith(':::mindmap\n{"map":true}\n:::')).toBe(true);
  });
  it("recognizes an already renamed final section and supports the CONTRAN heading", () => {
    expect(extractBankFocus("Aula.\n\n## O que a banca mais cobra\n\n**Art. 2º** Regra.")).toEqual({
      content: "Aula.",
      bankFocus: "**Art. 2º** Regra.",
    });
    expect(
      extractBankFocus(
        "Aula.\n\n## Base Legal Destacada (Resoluções CONTRAN + CTB)\n\n**Resolução** Regra.\n\n## Explicação\n\nTexto.",
      ),
    ).toEqual({ content: "Aula.\n\n## Explicação\n\nTexto.", bankFocus: "**Resolução** Regra." });
  });
});

describe("plural and countLabel", () => {
  it("use the singular only for exactly one", async () => {
    const { plural, countLabel } = await import("@/lib/study");
    expect(countLabel(1, "acerto", "acertos")).toBe("1 acerto");
    expect(countLabel(0, "questão", "questões")).toBe("0 questões");
    expect(countLabel(2, "questão salva", "questões salvas")).toBe("2 questões salvas");
    expect(plural(1, "respondida", "respondidas")).toBe("respondida");
  });
});
