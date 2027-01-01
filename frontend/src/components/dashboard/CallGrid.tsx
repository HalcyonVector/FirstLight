import Link from "next/link";
import { useMemo } from "react";
import { CELL, gridDates, gridRows, type GridRow } from "@/lib/callGrid";
import type { BreakoutCall } from "@/lib/types";
import { shortDate } from "@/components/shared/Charts";

const nameOf = (call: BreakoutCall) => call.full_name.split("/").pop() ?? call.full_name;

function outcome(call: BreakoutCall): string {
  if (call.status === "hit") return call.best_rank ? `reached no. ${call.best_rank}` : "came true";
  if (call.status === "miss") return "missed";
  return `${call.accel.toFixed(1)} times its pace`;
}

/** Every recent call as a row, every day as a square sized by the stars it brought. */
export function CallGrid({ calls }: { calls: BreakoutCall[] }) {
  const dates = useMemo(() => gridDates(calls), [calls]);
  const rows = useMemo(() => gridRows(calls, dates), [calls, dates]);
  return (
    <div className="callgrid">
      <div className="griddates" aria-hidden="true">
        <span />
        <div>
          {[0, 7, 14, 21, dates.length - 1].map((i) => (
            <span key={i} style={{ left: `${((i + 0.5) / 30) * 100}%` }}>
              {dates[i] ? shortDate(dates[i]) : ""}
            </span>
          ))}
        </div>
      </div>
      {rows.map((row) => (
        <Row key={row.call.id} row={row} columns={dates.length || 30} />
      ))}
      <div className="gridkey">
        <span>
          <i className="before" /> Stars that day, before the call
        </span>
        <span>
          <i className="called" /> After the call
        </span>
        <span>
          <i className="hit" /> After a call that came true
        </span>
      </div>
    </div>
  );
}

function Row({ row, columns }: { row: GridRow; columns: number }) {
  const { call, squares } = row;
  const middle = CELL / 2;
  return (
    <Link
      className={`gridrow ${call.status}`}
      href={`/repos/${call.id}`}
      aria-label={`${call.full_name}, called ${shortDate(call.called_on)}, ${outcome(call)}`}
    >
      <span className="gridname">{nameOf(call)}</span>
      <svg viewBox={`0 0 ${columns * CELL} ${CELL}`} aria-hidden="true">
        {squares.map((s) => (
          <rect
            key={s.date}
            className={s.phase}
            x={s.column * CELL + middle - s.size / 2}
            y={middle - s.size / 2}
            width={s.size}
            height={s.size}
          >
            <title>{`${shortDate(s.date)}: ${s.gained} stars`}</title>
          </rect>
        ))}
      </svg>
      <span className="gridnote">{outcome(call)}</span>
    </Link>
  );
}
