import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { diagnose, REVIEW_TRACKS, reviewTrack, reviewUnitLabel, unitTag } from "@/lib/learning";
import { LAW_TRACK_INFO, LAW_TRACKS, lawModule, lawTrackBySlug } from "@/lib/tracks";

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
  it("keeps every Direito track in the queue and reads unknown values as CTB", () => {
    for (const t of LAW_TRACKS) expect(reviewTrack(t)).toBe(t);
    expect(reviewTrack("historia")).toBe("ctb");
    expect(REVIEW_TRACKS.slice(0, 2)).toEqual(["ctb", "contran"]);
  });
  it("labels Direito modules with their track", () => {
    expect(unitTag("penal", 2)).toBe("Penal · Mód. 2");
    expect(reviewUnitLabel("igualdade_racial", 1)).toBe(
      "Igualdade Racial · Módulo 01 · Crimes de Preconceito de Raça ou de Cor e Injúria Racial",
    );
    expect(reviewUnitLabel("adm", 1)).toBe(
      "Administrativo · Módulo 01 · Processo Administrativo Federal",
    );
    // A module missing from the catalog falls back to the track title.
    expect(reviewUnitLabel("adm", 10)).toBe("Administrativo · Módulo 10 · Direito Administrativo");
  });
  it("maps each track to one unique URL slug", () => {
    const slugs = LAW_TRACKS.map((t) => LAW_TRACK_INFO[t].slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const t of LAW_TRACKS) expect(lawTrackBySlug(LAW_TRACK_INFO[t].slug)).toBe(t);
    expect(lawTrackBySlug("contran")).toBeUndefined();
  });
  it("cites a referencia-ctresb file for every planned module and none for a pending one", () => {
    for (const t of LAW_TRACKS)
      for (const m of LAW_TRACK_INFO[t].modules) {
        expect(m.number).toBeGreaterThanOrEqual(1);
        expect(m.number).toBeLessThanOrEqual(10);
        if (m.status === "pendente") expect(m.sources).toEqual([]);
        else {
          expect(m.sources.length).toBeGreaterThan(0);
          for (const s of m.sources) expect(existsSync(s), s).toBe(true);
        }
      }
    expect(lawModule("igualdade_racial", 3)?.status).toBe("pendente");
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
  it("separates the same module number across tracks and totals each track", () => {
    const at = "2026-12-27T12:00:00Z";
    const d = diagnose([
      { chapter: 1, track: "penal", subject: "A", correct: true, at },
      { chapter: 1, track: "igualdade_racial", subject: "B", correct: false, at },
      { chapter: 1, track: "igualdade_racial", subject: "C", correct: true, at },
      { chapter: 3, subject: "D", correct: true, at },
    ]);
    expect(d.byChapter.map((c) => [c.track, c.number, c.total])).toEqual([
      ["ctb", 3, 1],
      ["igualdade_racial", 1, 2],
      ["penal", 1, 1],
    ]);
    expect(d.byTrack.map((t) => [t.track, t.total, t.correct, t.accuracy])).toEqual([
      ["ctb", 1, 1, 100],
      ["igualdade_racial", 2, 1, 50],
      ["penal", 1, 1, 100],
    ]);
  });
});
