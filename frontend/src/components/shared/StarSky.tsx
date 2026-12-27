"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { layoutSky, shortName, type SkyCall, type SkyFrame, type SkyPoint } from "@/lib/sky";
import { formatCount, formatStat } from "@/lib/utils";
import { useStarChecks } from "@/components/shared/Signals";

const WIDE: SkyFrame = { w: 760, h: 520, pad: { l: 14, r: 44, t: 18, b: 40 }, names: 7, font: 13 };
/** Full page width, for the Breakouts page. */
const PANORAMA: SkyFrame = {
  w: 1180,
  h: 500,
  pad: { l: 14, r: 50, t: 18, b: 40 },
  names: 10,
  font: 13,
};
const NARROW: SkyFrame = {
  w: 360,
  h: 420,
  pad: { l: 12, r: 36, t: 44, b: 40 },
  names: 3,
  font: 12,
};

/** Where the horizon falls, as a share of the wide map's height. Lets the page line text up with it. */
export function horizonShare(points: SkyPoint[], calls: SkyCall[]): number {
  const l = layoutSky(points, calls, WIDE);
  return l ? l.horizonY / WIDE.h : 0.5;
}

/**
 * The week's top list as a night sky. Every dot is a real repository, placed by
 * total stars and stars gained this week. The horizon is the gain needed to make
 * the list, and the repos we have called sit below it until they rise.
 */
export function StarSky({
  points,
  calls,
  panorama,
}: {
  points: SkyPoint[];
  calls: SkyCall[];
  panorama?: boolean;
}) {
  const checks = useStarChecks(useMemo(() => points.slice(0, 100).map((p) => p.id), [points]));
  const flagged = useMemo(
    () =>
      new Set(
        Object.entries(checks)
          .filter(([, c]) => c.verdict === "suspicious")
          .map(([id]) => Number(id)),
      ),
    [checks],
  );
  return (
    <div className="sky">
      <SkyMap
        className="skywide"
        frame={panorama ? PANORAMA : WIDE}
        points={points}
        calls={calls}
        flagged={flagged}
      />
      <SkyMap
        className="skynarrow"
        frame={NARROW}
        points={points}
        calls={calls}
        flagged={flagged}
      />
      <div className="skykey">
        <span>
          <i className="kdot" /> In the weekly top {points.length || 100}
        </span>
        <span>
          <svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden="true">
            <path d={star(7)} fill="var(--ember)" />
          </svg>{" "}
          Our open calls, with a trail from call day
        </span>
        <span>
          <i className="kring" /> Stars arriving without forks
        </span>
      </div>
    </div>
  );
}

/** Four-point star, the same shape as the one in the logo. */
function star(r: number): string {
  const k = r * 0.26;
  return `M0 ${-r} L${k} ${-k} L${r} 0 L${k} ${k} L0 ${r} L${-k} ${k} L${-r} 0 L${-k} ${-k} Z`;
}

function SkyMap({
  className,
  frame,
  points,
  calls,
  flagged,
}: {
  className: string;
  frame: SkyFrame;
  points: SkyPoint[];
  calls: SkyCall[];
  flagged: Set<number>;
}) {
  const l = useMemo(() => layoutSky(points, calls, frame), [points, calls, frame]);
  const [on, setOn] = useState<number | null>(null);
  if (!l)
    return (
      <div className={`skymap ${className}`} style={{ aspectRatio: `${frame.w} / ${frame.h}` }} />
    );

  const call = l.calls.find((c) => c.id === on);
  const active = call ?? l.dots.find((d) => d.id === on);
  const bind = (id: number) => ({
    onPointerEnter: () => setOn(id),
    onPointerLeave: () => setOn(null),
    onFocus: () => setOn(id),
    onBlur: () => setOn(null),
  });
  const narrow = frame === NARROW;
  const floor = frame.h - frame.pad.b;

  return (
    <div className={`skymap ${className}`} style={{ aspectRatio: `${frame.w} / ${frame.h}` }}>
      <i
        className="horizon"
        style={{ top: `${(l.horizonY / frame.h) * 100}%` }}
        aria-hidden="true"
      />
      <svg
        viewBox={`0 0 ${frame.w} ${frame.h}`}
        role="group"
        aria-label={`Map of this week's ${points.length} fastest growing repositories and our ${calls.length} open breakout calls`}
      >
        <g className="skyaxis" aria-hidden="true">
          {l.yTicks.map((t) => (
            <g key={t.v}>
              <line x1={0} x2={frame.w - frame.pad.r + 6} y1={t.y} y2={t.y} />
              <text x={frame.w} y={t.y + 4} textAnchor="end">
                +{formatStat(t.v).replace(".0", "")}
              </text>
            </g>
          ))}
          {l.xTicks.map((t) => (
            <text key={t.v} x={t.x} y={floor + 16} textAnchor="middle">
              {formatStat(t.v).replace(".0", "")}
            </text>
          ))}
          <text x={frame.w - frame.pad.r} y={frame.h - 4} textAnchor="end">
            total stars
          </text>
          <text x={frame.w} y={frame.pad.t - 6} textAnchor="end">
            stars this week
          </text>
        </g>

        <g className="skyline" aria-hidden="true">
          {/* On phones the dots reach this far left, so the label goes under the line. */}
          <text x={0} y={l.horizonY + (narrow ? 21 : -10)}>
            Weekly top {points.length} starts at +{formatCount(l.cutoff)}
          </text>
          {!narrow && (
            <text className="below" x={0} y={l.horizonY + 21}>
              Not there yet
            </text>
          )}
        </g>

        {l.dots.map((d, i) => (
          <Link
            key={d.id}
            href={`/repos/${d.id}`}
            prefetch={false}
            tabIndex={l.labels.some((x) => x.id === d.id) ? 0 : -1}
            aria-label={`${d.full_name}, ${formatStat(d.gain)} stars this week`}
            className={`skydot${flagged.has(d.id) ? " flagged" : ""}${on === d.id ? " on" : ""}`}
            style={{ ["--i" as string]: i }}
            {...bind(d.id)}
          >
            <circle className="hit" cx={d.x} cy={d.y} r={10} />
            <circle className="dot" cx={d.x} cy={d.y} r={on === d.id ? 5 : 3.2} />
          </Link>
        ))}

        {l.calls.map((c) => (
          <Link
            key={c.id}
            href={`/repos/${c.id}`}
            prefetch={false}
            aria-label={`Breakout call: ${c.full_name}, ${formatStat(c.gain)} stars this week`}
            className={`skycall${on === c.id ? " on" : ""}`}
            {...bind(c.id)}
          >
            <line className="trail" x1={c.x0} y1={c.y0} x2={c.x} y2={c.y} />
            <circle className="from" cx={c.x0} cy={c.y0} r={2} />
            <circle className="hit" cx={c.x} cy={c.y} r={16} />
            <g transform={`translate(${c.x} ${c.y})`}>
              <path d={star(on === c.id ? 12 : 9.5)} />
            </g>
          </Link>
        ))}

        <g className="skynames" aria-hidden="true">
          {l.labels.map((x) => (
            <text
              key={x.id}
              className={x.call ? "call" : undefined}
              x={x.tx}
              y={x.ty + 4}
              textAnchor={x.anchor}
              fontSize={frame.font}
            >
              {x.text}
            </text>
          ))}
        </g>
      </svg>
      {/* Repos can't gain more stars than they have, so this corner is always empty. */}
      <p className="skyread" aria-hidden="true">
        {active ? (
          <>
            <b>{shortName(active.full_name)}</b>+{formatStat(active.gain)} this week,{" "}
            {formatStat(active.stars)} in total
            {call && <> (was +{formatStat(call.gainAtCall)} when called)</>}
            {flagged.has(active.id) && <>, few new forks</>}
          </>
        ) : (
          <>
            <b>Every dot is a real repository</b>
            <span className="finehover">Point at one to see it</span>
          </>
        )}
      </p>
    </div>
  );
}
