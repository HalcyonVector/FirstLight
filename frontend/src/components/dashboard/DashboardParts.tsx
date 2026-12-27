"use client";

/** Clipped text, the empty state and the loading state. */
import { useState } from "react";
import { cn } from "@/lib/utils";

/** Shows the first `limit` children on phones, with a button for the rest. Desktop shows all. */
export function Clip({
  count,
  limit,
  label,
  className,
  children,
}: {
  count: number;
  limit: number;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const clipped = !open && count > limit;
  return (
    <>
      <div
        className={cn(className, clipped && "clip")}
        style={{ ["--clip" as string]: limit }}
        data-limit={limit}
      >
        {children}
      </div>
      {clipped && (
        <button className="showmore" onClick={() => setOpen(true)}>
          Show all {count} {label}
        </button>
      )}
    </>
  );
}

export function EmptyState() {
  return (
    <div className="note" style={{ marginTop: 30 }}>
      No dashboard data yet. Once the backend has ingested trending repositories, the lead story and
      leaderboards will populate here automatically.
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div style={{ marginTop: 26 }}>
      <div className="front">
        <div>
          <div className="skel" style={{ height: 60, width: "80%", marginBottom: 16 }} />
          <div className="skel" style={{ height: 20, width: "60%", marginBottom: 24 }} />
          <div className="skel" style={{ height: 140 }} />
        </div>
        <div>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skel" style={{ height: 44, marginBottom: 10 }} />
          ))}
        </div>
      </div>
    </div>
  );
}
