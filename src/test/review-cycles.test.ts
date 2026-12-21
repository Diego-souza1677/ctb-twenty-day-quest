import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { REVIEW_CYCLES, scheduleReviews } from "@/lib/learning";

const DIR = path.resolve(__dirname, "../../scripts/revisoes");
// dia-N.json (CTB, Dia N) and contran-N.json (Resoluções CONTRAN, Módulo N).
const blocks = fs
  .readdirSync(DIR)
  .filter((f) => /^(dia|contran)-\d+\.json$/.test(f))
  .map((f) => ({ file: f, ...JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) }));

describe("spaced-review cycle blocks", () => {
  it("has a cycle for every scheduled review stage", () => {
    const stages = scheduleReviews(new Date()).map((r) => r.stage);
    expect(stages.map((s) => REVIEW_CYCLES[s]?.size)).toEqual([12, 15, 15]);
  });
  it("names each file after its track and unit", () => {
    for (const b of blocks)
      expect(b.file).toBe(`${b.track === "contran" ? "contran" : "dia"}-${b.day_number}.json`);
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
