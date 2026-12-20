import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { REVIEW_CYCLES, scheduleReviews } from "@/lib/learning";

const DIR = path.resolve(__dirname, "../../scripts/revisoes");
const blocks = fs
  .readdirSync(DIR)
  .filter((f) => /^dia-\d+\.json$/.test(f))
  .map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));

describe("spaced-review cycle blocks", () => {
  it("has a cycle for every scheduled review stage", () => {
    const stages = scheduleReviews(new Date()).map((r) => r.stage);
    expect(stages.map((s) => REVIEW_CYCLES[s]?.size)).toEqual([12, 15, 15]);
  });
  it("seeds each day with the size and balanced key of every cycle", () => {
    expect(blocks.length).toBeGreaterThan(0);
    for (const day of blocks)
      for (const [stage, { size }] of Object.entries(REVIEW_CYCLES)) {
        const items = day.cycles[stage] as { is_correct: boolean }[];
        expect(items, `dia ${day.day_number}, ciclo ${stage}`).toHaveLength(size);
        const right = items.filter((q) => q.is_correct).length;
        expect(Math.abs(right - size / 2)).toBeLessThanOrEqual(1);
      }
  });
});
