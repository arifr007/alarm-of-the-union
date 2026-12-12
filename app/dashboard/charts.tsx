"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";

export type Series = { key: string; label: string; color: string };
type Datum = { at: string } & Record<string, unknown>;

const W = 1000;

const val = (d: Datum, key: string) => {
  const v = d[key];
  return v === null || v === undefined ? null : Number(v);
};

function niceMax(n: number) {
  if (n <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(n));
  const s = n / p;
  return (s <= 1 ? 1 : s <= 2 ? 2 : s <= 5 ? 5 : 10) * p;
}

export function TimeChart({
  data,
  series,
  kind,
  format,
  label,
  height = 220,
  empty = "No data in this range.",
}: {
  data: Datum[];
  series: Series[];
  kind: "area" | "bars" | "lines";
  format: (n: number) => string;
  label: (at: string) => string;
  height?: number;
  empty?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const n = data.length;
  const stacked = kind !== "lines";
  const sums = data.map((d) => series.reduce((s, x) => s + (val(d, x.key) ?? 0), 0));
  const peak = stacked ? Math.max(0, ...sums) : Math.max(0, ...data.flatMap((d) => series.map((x) => val(d, x.key) ?? 0)));
  const max = niceMax(peak);
  const y = (v: number) => height - (v / max) * height;
  const slot = W / Math.max(1, n);
  const x = (i: number) => (kind === "bars" ? slot * i + slot / 2 : n > 1 ? (i / (n - 1)) * W : W / 2);

  if (!n || peak === 0) return <p className="empty chart-empty">{empty}</p>;

  const pick = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    setHover(kind === "bars" ? Math.min(n - 1, Math.floor(f * n)) : Math.round(f * (n - 1)));
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") setHover((h) => Math.min(n - 1, (h ?? -1) + 1));
    if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? n) - 1));
    if (e.key === "Escape") setHover(null);
  };

  const shapes = series.map((s, si) => {
    const base = data.map((d) => series.slice(0, si).reduce((sum, x) => sum + (val(d, x.key) ?? 0), 0));
    if (kind === "lines") {
      const runs: string[] = [];
      let cur = "";
      data.forEach((d, i) => {
        const v = val(d, s.key);
        if (v === null) {
          if (cur) runs.push(cur);
          cur = "";
        } else cur += `${cur ? "L" : "M"}${x(i)},${y(v)}`;
      });
      if (cur) runs.push(cur);
      return <path key={s.key} d={runs.join("")} fill="none" stroke={s.color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />;
    }
    if (kind === "area") {
      const top = data.map((d, i) => `${x(i)},${y(base[i] + (val(d, s.key) ?? 0))}`);
      const bottom = data.map((_, i) => `${x(i)},${y(base[i])}`).reverse();
      return (
        <g key={s.key}>
          <path d={`M${top.join("L")}L${bottom.join("L")}Z`} fill={s.color} fillOpacity={0.22} />
          <path d={`M${top.join("L")}`} fill="none" stroke={s.color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </g>
      );
    }
    const bw = Math.max(2, slot * 0.72);
    return (
      <g key={s.key} fill={s.color}>
        {data.map((d, i) => {
          const v = val(d, s.key) ?? 0;
          if (!v) return null;
          const top = y(base[i] + v);
          return <rect key={i} x={x(i) - bw / 2} y={top} width={bw} height={Math.max(0, y(base[i]) - top - 1)} rx={2} />;
        })}
      </g>
    );
  });

  const ticks = n <= 1 ? [0] : [0, Math.round((n - 1) / 3), Math.round((2 * (n - 1)) / 3), n - 1];
  const at = hover === null ? null : data[hover];
  const left = hover === null ? 0 : (x(hover) / W) * 100;

  return (
    <figure className="tchart">
      {series.length > 1 && (
        <ul className="legend">
          {series.map((s) => (
            <li key={s.key}>
              <span className="swatch" style={{ background: s.color }} />
              {s.label}
            </li>
          ))}
        </ul>
      )}
      <div className="tchart-body">
        <div className="y-labels" style={{ height }}>
          <span>{format(max)}</span>
          <span>{format(max / 2)}</span>
          <span>0</span>
        </div>
        <div
          className="tchart-plot"
          style={{ height }}
          tabIndex={0}
          role="img"
          aria-label={`${series.map((s) => s.label).join(", ")} over time. Use the arrow keys to read each point.`}
          onPointerMove={(e: PointerEvent<HTMLDivElement>) => pick(e.clientX, e.currentTarget)}
          onPointerLeave={() => setHover(null)}
          onKeyDown={keys}
          onBlur={() => setHover(null)}
        >
          <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" width="100%" height={height} aria-hidden>
            {[0, 0.5, 1].map((g) => (
              <line key={g} x1={0} x2={W} y1={y(max * g)} y2={y(max * g)} className="grid" vectorEffect="non-scaling-stroke" />
            ))}
            {shapes}
          </svg>
          {at && (
            <>
              <span className="crosshair" style={{ left: `${left}%` }} />
              <div className={`tip-card${left > 60 ? " flip" : ""}`} style={{ left: `${left}%` }}>
                <strong>{label(at.at)}</strong>
                {series.map((s) => {
                  const v = val(at, s.key);
                  return (
                    <span key={s.key} className="tip-row">
                      <span className="swatch" style={{ background: s.color }} />
                      {s.label}
                      <b>{v === null ? "–" : format(v)}</b>
                    </span>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="x-labels">
        {ticks.map((i, k) => (
          <span key={k} style={{ left: `${(x(i) / W) * 100}%` }}>
            {label(data[i].at)}
          </span>
        ))}
      </div>
      <details className="as-table">
        <summary>Show as a table</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                {series.map((s) => (
                  <th key={s.key} className="num">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data
                .filter((d) => series.some((s) => val(d, s.key)))
                .map((d) => (
                  <tr key={d.at}>
                    <td>{label(d.at)}</td>
                    {series.map((s) => {
                      const v = val(d, s.key);
                      return (
                        <td key={s.key} className="num">
                          {v === null ? "–" : format(v)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

export function Sparkline({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values);
  if (values.length < 2 || values.every((v) => v === 0)) return <span className="spark-empty" />;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${30 - (v / max) * 28}`).join(" ");
  return (
    <svg className="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden>
      <polyline points={pts} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

export type Bar = { label: string; value: number; display: string; note?: string; tone?: "bad" | "warn" };

export function BarList({ rows, color, max: top, empty = "No data in this range." }: { rows: Bar[]; color: string; max?: number; empty?: string }) {
  if (!rows.length) return <p className="empty">{empty}</p>;
  const max = top ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="barlist">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="barlist-text">
            <span className="barlist-label">{r.label}</span>
            <span className={`barlist-value${r.tone ? ` ${r.tone}` : ""}`}>{r.display}</span>
          </div>
          <span className="barlist-track">
            <span className="barlist-fill" style={{ width: `${Math.max(r.value ? 2 : 0, (r.value / max) * 100)}%`, background: color }} />
          </span>
          {r.note && <span className="barlist-note">{r.note}</span>}
        </li>
      ))}
    </ul>
  );
}

export function Funnel({ steps }: { steps: { label: string; value: number }[] }) {
  const first = Math.max(1, steps[0]?.value ?? 1);
  return (
    <ol className="funnel">
      {steps.map((s, i) => {
        const prev = i ? steps[i - 1].value : s.value;
        const pct = prev ? Math.round((s.value / prev) * 100) : 0;
        return (
          <li key={s.label}>
            <span className="funnel-label">{s.label}</span>
            <span className="funnel-track">
              <span className="funnel-fill" style={{ width: `${Math.max(s.value ? 3 : 0, (s.value / first) * 100)}%` }} />
              <span className="funnel-value">{s.value.toLocaleString("en-US")}</span>
            </span>
            <span className="funnel-pct">{i === 0 ? "" : prev ? `${pct}% of the step before` : "–"}</span>
          </li>
        );
      })}
    </ol>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function Heatmap({ cells }: { cells: { day: number; hour: number; count: number }[] }) {
  const max = Math.max(1, ...cells.map((c) => c.count));
  const get = (day: number, hour: number) => cells.find((c) => c.day === day && c.hour === hour)?.count ?? 0;
  if (!cells.length) return <p className="empty">No requests in the last 7 days.</p>;
  return (
    <div className="heatmap-wrap">
      <div className="heatmap" role="table" aria-label="Requests by day and hour">
        <span />
        {Array.from({ length: 24 }, (_, h) => (
          <span key={h} className="hm-hour" aria-hidden>
            {h % 6 === 0 ? h : ""}
          </span>
        ))}
        {DAYS.map((name, d) => (
          <div key={name} className="hm-row" role="row">
            <span className="hm-day" role="rowheader">
              {name}
            </span>
            {Array.from({ length: 24 }, (_, h) => {
              const c = get(d + 1, h);
              return (
                <span
                  key={h}
                  role="cell"
                  className="hm-cell"
                  title={`${name} ${h}:00 · ${c} request${c === 1 ? "" : "s"}`}
                  aria-label={`${name} ${h}:00, ${c} requests`}
                  style={{ background: c ? `rgb(51 102 194 / ${0.15 + (c / max) * 0.85})` : undefined }}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="hm-legend">
        <span>Fewer</span>
        {[0.15, 0.4, 0.65, 1].map((a) => (
          <span key={a} className="hm-cell" style={{ background: `rgb(51 102 194 / ${a})` }} />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}
