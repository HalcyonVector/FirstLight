import type { BreakoutCall, RepoCard } from "./types";

/** One repository on the star map. */
export interface SkyPoint {
  id: number;
  full_name: string;
  stars: number;
  gain: number;
}

/** A breakout call, with where it stood on the day it was called. */
export interface SkyCall extends SkyPoint {
  called_on: string;
  starsAtCall: number;
  gainAtCall: number;
}

/** What the map needs, trimmed on the server so the page doesn't carry 100 full repo records. */
export interface SkyData {
  points: SkyPoint[];
  total: number;
}

export const shortName = (full: string) => full.split("/").pop() ?? full;

export function toSkyPoints(items: RepoCard[]): SkyPoint[] {
  return items
    .filter((r) => r.stars_gained_week > 0 && r.latest_stars > 0)
    .map((r) => ({
      id: r.id,
      full_name: r.full_name,
      stars: r.latest_stars,
      gain: r.stars_gained_week,
    }));
}

export function toSkyCalls(calls: BreakoutCall[]): SkyCall[] {
  return calls
    .filter((c) => c.status === "open")
    .map((c) => ({
      id: c.id,
      full_name: c.full_name,
      stars: c.latest_stars,
      gain: Math.max(1, c.stars_gained_week),
      called_on: c.called_on,
      starsAtCall: c.stars_at_call,
      gainAtCall: Math.max(1, c.gain7_at_call),
    }));
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SkyLabel extends Box {
  id: number;
  text: string;
  anchor: "start" | "end" | "middle";
  tx: number;
  ty: number;
  call: boolean;
}

export interface SkyLayout {
  dots: (SkyPoint & { x: number; y: number })[];
  calls: (SkyCall & { x: number; y: number; x0: number; y0: number })[];
  labels: SkyLabel[];
  horizonY: number;
  cutoff: number;
  xTicks: { v: number; x: number }[];
  yTicks: { v: number; y: number }[];
}

export interface SkyFrame {
  w: number;
  h: number;
  /** Space kept for the axes and edge labels. */
  pad: { l: number; r: number; t: number; b: number };
  /** How many of the biggest movers to name. Calls are always tried first. */
  names: number;
  font: number;
}

const hits = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const round = (v: number) => Math.round(v * 10) / 10;

const decades = (lo: number, hi: number) => {
  const out: number[] = [];
  for (let v = 10 ** Math.ceil(Math.log10(lo)); v <= hi; v *= 10) out.push(v);
  return out;
};

/**
 * Lays out the star map: total stars across, stars gained this week up, both on
 * log scales. The horizon is the smallest weekly gain in the top list, so a
 * repo is above it exactly when it is in that list. Null until there is data.
 */
export function layoutSky(points: SkyPoint[], allCalls: SkyCall[], f: SkyFrame): SkyLayout | null {
  if (points.length < 2) return null;
  const called = new Set(allCalls.map((c) => c.id));
  const cutoff = Math.min(...points.map((p) => p.gain));
  const everyStars = [
    ...points.map((p) => p.stars),
    ...allCalls.flatMap((c) => [c.stars, c.starsAtCall]),
  ];
  const everyGain = [
    ...points.map((p) => p.gain),
    ...allCalls.flatMap((c) => [c.gain, c.gainAtCall]),
  ];
  const x0 = Math.min(...everyStars) * 0.5;
  const x1 = Math.max(...everyStars) * 1.25;
  const y0 = Math.min(Math.min(...everyGain) * 0.7, cutoff * 0.12);
  const y1 = Math.max(...everyGain) * 1.35;
  const scale = (v: number, lo: number, hi: number) => Math.log(v / lo) / Math.log(hi / lo);
  // Rounded, because Math.log can differ in the last digit between server and browser.
  const sx = (v: number) => round(f.pad.l + scale(v, x0, x1) * (f.w - f.pad.l - f.pad.r));
  const sy = (v: number) => round(f.h - f.pad.b - scale(v, y0, y1) * (f.h - f.pad.t - f.pad.b));

  const horizonY = sy(cutoff);
  const dots = points
    .filter((p) => !called.has(p.id))
    .map((p) => ({ ...p, x: sx(p.stars), y: sy(p.gain) }));
  const calls = allCalls.map((c) => ({
    ...c,
    x: sx(c.stars),
    y: sy(c.gain),
    x0: sx(c.starsAtCall),
    y0: sy(c.gainAtCall),
  }));

  // Name the calls, then the biggest movers, skipping any name with no free spot.
  const taken: Box[] = [
    ...dots.map((d) => ({ x: d.x - 4, y: d.y - 4, w: 8, h: 8 })),
    ...calls.map((c) => ({ x: c.x - 9, y: c.y - 9, w: 18, h: 18 })),
    ...calls.map((c) => ({
      x: Math.min(c.x, c.x0) - 2,
      y: Math.min(c.y, c.y0),
      w: Math.abs(c.x - c.x0) + 4,
      h: Math.abs(c.y - c.y0),
    })),
    { x: 0, y: horizonY - 24, w: f.w * 0.32, h: 48 },
  ];
  const labels: SkyLabel[] = [];
  const place = (p: { id: number; full_name: string; x: number; y: number }, call: boolean) => {
    const text = shortName(p.full_name);
    const w = text.length * f.font * 0.56;
    const h = f.font * 1.25;
    const gap = call ? 13 : 8;
    const spots: [SkyLabel["anchor"], number, number][] = [
      ["start", p.x + gap, p.y],
      ["end", p.x - gap, p.y],
      ["middle", p.x, p.y - gap - h / 2],
      ["middle", p.x, p.y + gap + h / 2],
    ];
    for (const [anchor, tx, ty] of spots) {
      const x = anchor === "start" ? tx : anchor === "end" ? tx - w : tx - w / 2;
      const box = { x, y: ty - h / 2, w, h };
      const inside = box.x >= 2 && box.x + w <= f.w - 2 && box.y >= 2 && box.y + h <= f.h - f.pad.b;
      if (!inside || taken.some((t) => hits(t, box))) continue;
      taken.push(box);
      labels.push({ ...box, id: p.id, text, anchor, tx, ty, call });
      return;
    }
  };
  calls.forEach((c) => place(c, true));
  [...dots]
    .sort((a, b) => b.gain - a.gain)
    .slice(0, f.names)
    .forEach((d) => place(d, false));

  return {
    dots,
    calls,
    labels,
    horizonY,
    cutoff,
    xTicks: decades(x0, x1).map((v) => ({ v, x: sx(v) })),
    yTicks: decades(y0, y1).map((v) => ({ v, y: sy(v) })),
  };
}
