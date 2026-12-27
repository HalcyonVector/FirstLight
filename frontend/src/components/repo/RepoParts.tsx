"use client";

/** Releases, the badge, metrics and the loading state. */
import { useState } from "react";
import type { RepoDetail } from "@/lib/types";
import { shortDate } from "@/components/shared/Charts";

export function Releases({ repo }: { repo: RepoDetail }) {
  return (
    <div className="chartcard" style={{ marginTop: 22 }}>
      <h4>
        Recent releases <span>{repo.releases!.length}</span>
      </h4>
      {repo.releases!.map((r) => (
        <a
          key={r.tag}
          className="relrow"
          href={r.url ?? `https://github.com/${repo.full_name}/releases`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span className="reltag">{r.tag}</span>
          <span className="relbody">
            {r.name && r.name !== r.tag && <b>{r.name}</b>}
            {r.snippet && <span>{r.snippet}</span>}
          </span>
          <span className="reldate">
            {shortDate(r.published_at)}
            {r.prerelease ? " · pre" : ""}
          </span>
        </a>
      ))}
    </div>
  );
}

/** Copies a Markdown README badge that links back to this page. */
export function BadgeCopy({ id }: { id: number }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    const origin = window.location.origin;
    const md = `[![momentum](${origin}/badge/${id})](${origin}/repos/${id})`;
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this Markdown:", md);
    }
  }
  return (
    <button className="linkbtn" onClick={copy}>
      {copied ? "Badge Markdown copied" : "Copy README badge"}
    </button>
  );
}

export function Metric({
  v,
  d,
  chg,
  ember,
}: {
  v: string;
  d: string;
  chg: string;
  ember?: boolean;
}) {
  return (
    <div className="mc">
      <div className={`mv${ember ? " e" : ""}`}>{v}</div>
      <div className="md">{d}</div>
      {chg && <div className="mch up">{chg}</div>}
    </div>
  );
}

export function RepoSkeleton() {
  return (
    <div style={{ marginTop: 40 }}>
      <div className="skel" style={{ height: 48, width: "60%", marginBottom: 14 }} />
      <div className="skel" style={{ height: 20, width: "80%", marginBottom: 26 }} />
      <div className="skel" style={{ height: 90, marginBottom: 24 }} />
      <div className="detailgrid">
        <div className="skel" style={{ height: 260 }} />
        <div className="skel" style={{ height: 260 }} />
      </div>
    </div>
  );
}
