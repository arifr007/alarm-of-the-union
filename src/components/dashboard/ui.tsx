import type { ReactNode } from "react";
import { Sparkline } from "./charts";
import type { Delta } from "./format";

export function Tile({ label, value, delta, spark, color, sub }: { label: string; value: string; delta: Delta; spark: number[]; color: string; sub?: string }) {
  return (
    <div className="tile">
      <span className="tile-label">{label}</span>
      <span className="tile-value">{value}</span>
      <span className={`tile-delta ${delta.tone}`}>{delta.text}</span>
      <Sparkline values={spark} color={color} />
      {sub && <span className="tile-sub">{sub}</span>}
    </div>
  );
}

export function Card({ title, note, children, action, wide }: { title: string; note?: string; children: ReactNode; action?: ReactNode; wide?: boolean }) {
  return (
    <section className={`box${wide ? " wide" : ""}`}>
      <div className="box-head">
        <div>
          <h2>{title}</h2>
          {note && <p className="box-note">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function DataTable({ head, rows }: { head: string[]; rows: unknown[][] }) {
  if (!rows.length) return <p className="empty">No data in this range.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} className={i ? "num" : undefined}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} className={j ? "num" : "mono"}>
                  {String(cell ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

