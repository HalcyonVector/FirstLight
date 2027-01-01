import type { BreakoutCall } from "@/lib/types";

/** Width of one day in the grid, in drawing units. */
export const CELL = 28;
const DAYS_SHOWN = 30;
const CALLS_SHOWN = 20;
const DAY_MS = 86_400_000;

export interface DaySquare {
  date: string;
  gained: number;
  column: number;
  size: number;
  /** Before the call, after it, or after a call that came true. */
  phase: "before" | "called" | "hit";
}

export interface GridRow {
  call: BreakoutCall;
  squares: DaySquare[];
}

/** Side of a day's square: its area follows the stars gained, up to a full cell. */
export function squareSize(gained: number): number {
  return Math.min(CELL - 1, Math.max(2.5, Math.sqrt(Math.max(gained, 0)) * 2.35));
}

/** The last 30 days that appear in the data, one date per column. */
export function gridDates(calls: BreakoutCall[]): string[] {
  const last = calls
    .flatMap((c) => c.days ?? [])
    .map(([date]) => date)
    .sort()
    .at(-1);
  if (!last) return [];
  const end = Date.parse(last);
  return Array.from({ length: DAYS_SHOWN }, (_, i) =>
    new Date(end - (DAYS_SHOWN - 1 - i) * DAY_MS).toISOString().slice(0, 10),
  );
}

/** One row per recent call, oldest call first, with a square for each day that was measured. */
export function gridRows(calls: BreakoutCall[], dates: string[]): GridRow[] {
  const column = new Map(dates.map((date, i) => [date, i]));
  return [...calls]
    .sort((a, b) => b.called_on.localeCompare(a.called_on))
    .slice(0, CALLS_SHOWN)
    .reverse()
    .map((call) => ({
      call,
      squares: (call.days ?? [])
        .filter(([date]) => column.has(date))
        .map(([date, gained]) => ({
          date,
          gained,
          column: column.get(date)!,
          size: squareSize(gained),
          phase: date < call.called_on ? "before" : call.status === "hit" ? "hit" : "called",
        })),
    }));
}
