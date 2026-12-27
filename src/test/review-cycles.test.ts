import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { REVIEW_CYCLES, scheduleReviews } from "@/lib/learning";
import { LAW_TRACKS } from "@/lib/tracks";

const DIR = path.resolve(__dirname, "../../scripts/revisoes");
// dia-N.json (CTB, Dia N), contran-N.json (Resoluções CONTRAN, Módulo N) and <track>-N.json for
// each Direito track (Módulo N).
const prefixes = ["dia", "contran", ...LAW_TRACKS];
const blocks = fs
  .readdirSync(DIR)
  .filter((f) => new RegExp(`^(${prefixes.join("|")})-\\d+\\.json$`).test(f))
  .map((f) => ({ file: f, ...JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) }));

describe("spaced-review cycle blocks", () => {
  it("has a cycle for every scheduled review stage", () => {
    const stages = scheduleReviews(new Date()).map((r) => r.stage);
    expect(stages.map((s) => REVIEW_CYCLES[s]?.size)).toEqual([12, 15, 15]);
  });
  it("names each file after its track and unit", () => {
    for (const b of blocks)
      expect(b.file).toBe(`${b.track === "ctb" ? "dia" : b.track}-${b.day_number}.json`);
  });
  it("seeds each unit with the size and balanced key of every cycle", () => {
    expect(blocks.length).toBeGreaterThan(0);
    for (const day of blocks)
      for (const [stage, { size }] of Object.entries(REVIEW_CYCLES)) {
        const items = day.cycles[stage] as { is_correct: boolean }[];
        expect(items, `${day.file}, ciclo ${stage}`).toHaveLength(size);
        const right = items.filter((q) => q.is_correct).length;
        expect(Math.abs(right - size / 2)).toBeLessThanOrEqual(1);
      }
  });
});
