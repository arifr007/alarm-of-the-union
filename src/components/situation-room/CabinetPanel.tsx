import type { CabinetMember } from "@/lib/cabinet";
import { MEMBER_LABELS } from "./labels";
import { memberTone } from "./phase";

export type Seat = CabinetMember & { status: string; note: string; position?: number };

export default function CabinetPanel({ cabinet, canConfirm, onGotUp }: { cabinet: Seat[]; canConfirm: boolean; onGotUp: (memberId: string) => void }) {
  return (
    <div className="panel">
      <h2>The cabinet</h2>
      <p className="muted small">Woken one at a time, kids first and Dad last. The number is the wake order.</p>
      <ul className="cabinet">
        {cabinet.map((m) => (
          <li key={m.id} className={m.status}>
            <span className="position">{m.position ?? "·"}</span>
            <span className="who">
              <strong>{m.name}</strong>
              <span className="muted small">{m.title}</span>
            </span>
            <span className={`pill ${memberTone(m.status)}`}>{MEMBER_LABELS[m.status] ?? m.status}</span>
            <button
              className="tiny"
              disabled={!canConfirm || m.status !== "awake"}
              onClick={() => onGotUp(m.id)}
            >
              Got up
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
