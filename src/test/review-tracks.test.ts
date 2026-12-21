import { describe, expect, it } from "vitest";
import { diagnose, reviewTrack, reviewUnitLabel, unitTag } from "@/lib/learning";

describe("CTB and CONTRAN share one review queue", () => {
  it("reads unknown or legacy rows as CTB", () => {
    expect(reviewTrack("contran")).toBe("contran");
    expect(reviewTrack("ctb")).toBe("ctb");
    expect(reviewTrack(undefined)).toBe("ctb");
  });
  it("labels chapters and modules", () => {
    expect(reviewUnitLabel("ctb", 4, { roman_numeral: "IV", title: "Dos Pedestres" })).toBe(
      "Capítulo IV · Dos Pedestres",
    );
    expect(reviewUnitLabel("contran", 1)).toBe(
      "Módulo 01 · Fiscalização de Alcoolemia e Substâncias Psicoativas",
    );
    expect(unitTag("contran", 3)).toBe("Mód. 3");
    expect(unitTag("ctb", 3)).toBe("Cap. 3");
  });
  it("keeps module N apart from chapter N in the diagnosis", () => {
    const at = "2026-12-20T12:00:00Z";
    const d = diagnose([
      { chapter: 1, subject: "A", correct: true, at },
      { chapter: 1, track: "contran", subject: "B", correct: false, at },
      { chapter: 2, subject: "C", correct: true, at },
    ]);
    expect(d.byChapter.map((c) => [c.track, c.number, c.total])).toEqual([
      ["ctb", 1, 1],
      ["ctb", 2, 1],
      ["contran", 1, 1],
    ]);
  });
});
