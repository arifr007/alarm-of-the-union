"use client";

import { useState } from "react";
import type { HouseholdState } from "@/lib/store";
import { groupBatches } from "./phase";

const FEED_PAGE = 6;
const FEEDS = [
  { id: "notes", label: "Chief of Staff's notes" },
  { id: "press", label: "Press briefing" },
] as const;
type FeedId = (typeof FEEDS)[number]["id"];

export default function Feed({ log: logs, press }: Pick<HouseholdState, "log" | "press">) {
  const [feed, setFeed] = useState<FeedId>("notes");
  const [shown, setShown] = useState(FEED_PAGE);
  const batches = groupBatches(press);
  const feedTotal = feed === "notes" ? logs.length : batches.length;
  const pickFeed = (f: FeedId) => {
    setFeed(f);
    setShown(FEED_PAGE);
  };
  const onTabKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next = feed === "notes" ? "press" : "notes";
    pickFeed(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  return (
    <div className="panel feed">
      <div className="tabs" role="tablist" aria-label="Updates" onKeyDown={onTabKey}>
        {FEEDS.map((f) => (
          <button
            key={f.id}
            id={`tab-${f.id}`}
            role="tab"
            aria-selected={feed === f.id}
            aria-controls="feed-panel"
            tabIndex={feed === f.id ? 0 : -1}
            onClick={() => pickFeed(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div id="feed-panel" role="tabpanel" aria-labelledby={`tab-${feed}`}>
        {feed === "notes" ? (
          <ul className="log">
            {logs.length === 0 && <li className="muted">Nothing yet. Notes appear here as the order moves.</li>}
            {logs.slice(0, shown).map((l) => (
              <li key={`${l.at}${l.text}`}>
                <time>{new Date(l.at).toLocaleTimeString("en-US")}</time>
                <span>{l.text}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="batches">
            <p className="muted small">Published in batches. Each batch is one database write.</p>
            {batches.length === 0 && <p className="muted">No statements yet.</p>}
            {batches.slice(0, shown).map((b) => (
              <div key={b.batch} className="batch">
                <div className="batch-head">
                  Batch {b.batch} · {b.entries.length} headline{b.entries.length === 1 ? "" : "s"} · 1 write
                </div>
                <ul>
                  {b.entries.map((e, i) => (
                    <li key={i}>{e.headline}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        </div>

      {feedTotal > shown ? (
        <button className="plain wide" onClick={() => setShown((s) => s + FEED_PAGE)}>
          Show more ({feedTotal - shown} older)
        </button>
      ) : (
        shown > FEED_PAGE && (
          <button className="plain wide" onClick={() => setShown(FEED_PAGE)}>
            Show less
          </button>
        )
      )}
    </div>
  );
}
