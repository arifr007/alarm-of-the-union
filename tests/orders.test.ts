import { describe, expect, it } from "vitest";
import { STALE_AFTER_MS, isOpen, isStale } from "@/lib/orders";
import type { OrderState } from "@/lib/store";

const order = (status: string, updatedAt = Date.now()): OrderState => ({ orderId: "EO-ABC123", status, note: "", requestedAt: updatedAt, updatedAt });

describe("orders", () => {
  it("treats running statuses as open", () => {
    expect(isOpen(order("awaiting-signature"))).toBe(true);
    expect(isOpen(order("sleeping"))).toBe(true);
    expect(isOpen(order("done"))).toBe(false);
    expect(isOpen(order("vetoed"))).toBe(false);
  });

  it("marks an open order stale after the timeout", () => {
    const now = Date.now();
    expect(isStale(order("sleeping", now - STALE_AFTER_MS - 1), now)).toBe(true);
    expect(isStale(order("sleeping", now - 1000), now)).toBe(false);
    expect(isStale(order("done", now - STALE_AFTER_MS - 1), now)).toBe(false);
  });
});
