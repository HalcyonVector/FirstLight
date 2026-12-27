import { describe, expect, it } from "vitest";
import { layoutSky, type SkyCall, type SkyFrame, type SkyPoint } from "./sky";

const frame: SkyFrame = { w: 760, h: 500, pad: { l: 12, r: 44, t: 16, b: 34 }, names: 5, font: 13 };
const points: SkyPoint[] = [
  { id: 1, full_name: "a/orca", stars: 177632, gain: 17662 },
  { id: 2, full_name: "b/strata", stars: 61495, gain: 7978 },
  { id: 3, full_name: "c/strata-two", stars: 61000, gain: 7900 },
  { id: 4, full_name: "d/cutoff", stars: 20000, gain: 870 },
];
const call: SkyCall = {
  id: 9,
  full_name: "e/small-one",
  stars: 684,
  gain: 96,
  called_on: "2026-12-08",
  starsAtCall: 633,
  gainAtCall: 182,
};

describe("layoutSky", () => {
  it("has nothing to draw without data", () => {
    expect(layoutSky([], [call], frame)).toBeNull();
  });

  it("puts the horizon at the smallest gain in the top list", () => {
    const l = layoutSky(points, [call], frame)!;
    expect(l.cutoff).toBe(870);
    expect(l.dots.find((d) => d.id === 4)!.y).toBeCloseTo(l.horizonY);
    expect(l.dots.every((d) => d.y <= l.horizonY + 0.001)).toBe(true);
    expect(l.calls[0].y).toBeGreaterThan(l.horizonY);
  });

  it("draws a called repo once, even when it is also in the top list", () => {
    const l = layoutSky(points, [{ ...call, id: 2, gain: 7978, stars: 61495 }], frame)!;
    expect(l.dots.some((d) => d.id === 2)).toBe(false);
    expect(l.calls).toHaveLength(1);
  });

  it("never overlaps two names and keeps them inside the frame", () => {
    const { labels } = layoutSky(points, [call], frame)!;
    expect(labels.some((x) => x.id === 9)).toBe(true);
    labels.forEach((a, i) => {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x + a.w).toBeLessThanOrEqual(frame.w);
      labels.slice(i + 1).forEach((b) => {
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      });
    });
  });
});
