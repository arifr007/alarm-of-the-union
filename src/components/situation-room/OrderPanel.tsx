import type { OrderState } from "@/lib/store";
import { ORDER_LABELS } from "./labels";
import { statusTone } from "./phase";

export default function OrderPanel({ current }: { current?: OrderState }) {
  return (
    <div className="panel">
      <h2>Executive Order</h2>
      {current ? (
        <div className="order">
          <div className="order-head">
            <span className="order-id">{current.orderId}</span>
            <span className={`pill ${statusTone(current.status)}`}>{ORDER_LABELS[current.status] ?? current.status}</span>
          </div>
          <p className="muted">{current.note}</p>
          {current.message && (
            <blockquote>
              “{current.message}”<cite>{current.variant === "drill-sergeant" ? "Drill Sergeant" : "Gentle Morning Show"}</cite>
            </blockquote>
          )}
        </div>
      ) : (
        <p className="muted">No orders yet. Press the big red button to begin.</p>
      )}
    </div>
  );
}
