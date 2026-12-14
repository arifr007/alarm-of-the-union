import { PRIMITIVES } from "@/lib/primitives";
import { PRIMITIVE_LABELS } from "./labels";

export type PrimitiveView = { status: string; note: string };

export default function PrimitivesPanel({ primitive }: { primitive: (n: number) => PrimitiveView }) {
  const lit = PRIMITIVES.filter((p) => primitive(p.n).status === "done").length;
  const skipped = PRIMITIVES.filter((p) => primitive(p.n).status === "skipped").length;
  return (
    <div className="panel">
      <h2 className="with-count">
        The twelve primitives <span className="count">
          {lit} of 12 done{skipped ? `, ${skipped} skipped` : ""}
        </span>
      </h2>
      <div className="bar thin">
        <span style={{ width: `${((lit + skipped) / 12) * 100}%` }} />
      </div>
      <ol className="primitives">
        {PRIMITIVES.map((p) => {
          const s = primitive(p.n);
          return (
            <li key={p.n} className={`card ${s.status}`}>
              <div className="card-head">
                <span className="card-title">
                  {p.n}. {p.name}
                </span>
                <span className={`pill ${s.status}`}>{PRIMITIVE_LABELS[s.status] ?? s.status}</span>
              </div>
              <p className={s.note ? "note" : "explain"}>{s.note || p.explain}</p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
