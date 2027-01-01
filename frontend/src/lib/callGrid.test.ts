import { describe, expect, it } from "vitest";
import { CELL, gridDates, gridRows, squareSize } from "./callGrid";
import type { BreakoutCall } from "./types";

const call = (over: Partial<BreakoutCall>): BreakoutCall => ({
  id: 1,
  full_name: "a/b",
  description: null,
  language: null,
  called_on: "2026-12-20",
  stars_at_call: 1000,
  gain7_at_call: 200,
  accel: 4,
  latest_stars: 1200,
  stars_gained_week: 100,
  momentum_score: 50,
  status: "open",
  hit_on: null,
  best_rank: null,
  lead_days: null,
  days: [
    ["2026-12-19", 9],
    ["2026-12-20", 36],
  ],
  ...over,
});

describe("squareSize", () => {
  it("grows with the square root, so area follows stars", () => {
    expect(squareSize(64) / squareSize(16)).toBeCloseTo(2);
  });
  it("stays visible at zero or below, and never fills more than a cell", () => {
    expect(squareSize(0)).toBe(2.5);
    expect(squareSize(-30)).toBe(2.5);
    expect(squareSize(9999)).toBe(CELL - 1);
  });
});

describe("gridDates", () => {
  it("covers 30 days ending on the newest day measured", () => {
    const dates = gridDates([call({})]);
    expect(dates).toHaveLength(30);
    expect(dates[0]).toBe("2026-11-21");
    expect(dates.at(-1)).toBe("2026-12-20");
  });
  it("is empty when no call has daily data", () => {
    expect(gridDates([call({ days: undefined })])).toEqual([]);
  });
});

describe("gridRows", () => {
  it("separates days before the call from days after it", () => {
    const [row] = gridRows([call({})], gridDates([call({})]));
    expect(row.squares.map((s) => s.phase)).toEqual(["before", "called"]);
    const [hit] = gridRows([call({ status: "hit" })], gridDates([call({})]));
    expect(hit.squares.map((s) => s.phase)).toEqual(["before", "hit"]);
  });
  it("leaves a gap for a day that was not measured", () => {
    const c = call({
      days: [
        ["2026-12-18", 1],
        ["2026-12-20", 1],
      ],
    });
    expect(gridRows([c], gridDates([c]))[0].squares.map((s) => s.column)).toEqual([27, 29]);
  });
  it("keeps the 20 newest calls, oldest first", () => {
    const calls = Array.from({ length: 25 }, (_, i) =>
      call({ id: i, called_on: `2026-12-${String(i + 1).padStart(2, "0")}` }),
    );
    const rows = gridRows(calls, gridDates(calls));
    expect(rows).toHaveLength(20);
    expect(rows[0].call.id).toBe(5);
    expect(rows.at(-1)!.call.id).toBe(24);
  });
});
