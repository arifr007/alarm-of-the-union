import { describe, expect, it } from "vitest";
import { groupBatches, headline, memberTone, parseDuration, phaseOf, statusTone } from "@/components/situation-room/phase";
import type { OrderState } from "@/lib/store";

const now = Date.now();
const order = (status: string): OrderState => ({ orderId: "EO-ABC123", status, note: "", requestedAt: now, updatedAt: now });

describe("phaseOf", () => {
  it("follows an order from start to done", () => {
    expect(phaseOf(undefined, "", undefined, now)).toBe("start");
    expect(phaseOf(order("queued"), "", undefined, now)).toBe("drafting");
    expect(phaseOf(order("awaiting-signature"), "", undefined, now)).toBe("sign");
    expect(phaseOf(order("awaiting-signature"), "EO-ABC123", undefined, now)).toBe("sent");
    expect(phaseOf(order("sleeping"), "", undefined, now)).toBe("sleep");
    expect(phaseOf(order("ringing"), "", "asleep", now)).toBe("wake");
    expect(phaseOf(order("done"), "", "up", now)).toBe("done");
    expect(phaseOf(order("vetoed"), "", undefined, now)).toBe("start");
  });

  it("goes back to start when an order went quiet", () => {
    expect(phaseOf({ ...order("sleeping"), updatedAt: now - 60 * 60 * 1000 }, "", undefined, now)).toBe("start");
  });
});

describe("headline", () => {
  it("counts down while the alarm sleeps", () => {
    expect(headline("sleep", order("sleeping"), 12, 0, 6, undefined, now)).toContain("12s");
  });

  it("tells the user to confirm Dad", () => {
    expect(headline("wake", order("waking"), 0, 6, 6, "awake", now)).toContain("Dad got up");
    expect(headline("wake", order("waking"), 0, 2, 6, "asleep", now)).toContain("2 of 6");
  });

  it("explains an ended order", () => {
    expect(headline("start", undefined, 0, 0, 6, undefined, now)).toContain("big red button");
    expect(headline("start", order("vetoed"), 0, 0, 6, undefined, now)).toContain("EO-ABC123 ended");
  });
});

describe("parseDuration", () => {
  it("reads seconds, minutes, hours and days", () => {
    expect(parseDuration("30")).toBe(30_000);
    expect(parseDuration("2m")).toBe(120_000);
    expect(parseDuration("1h")).toBe(3_600_000);
    expect(parseDuration("1d")).toBe(86_400_000);
    expect(parseDuration("soon")).toBe(120_000);
  });
});

describe("groupBatches", () => {
  it("groups presses by batch, newest first", () => {
    const press = [
      { batch: "a", batchSize: 2, at: 1, headline: "one" },
      { batch: "a", batchSize: 2, at: 2, headline: "two" },
      { batch: "b", batchSize: 1, at: 3, headline: "three" },
    ];
    expect(groupBatches(press).map((g) => [g.batch, g.entries.length])).toEqual([["b", 1], ["a", 2]]);
  });
});

describe("tones", () => {
  it("maps statuses to tones", () => {
    expect(statusTone("done")).toBe("done");
    expect(statusTone("vetoed-by-silence")).toBe("failed");
    expect(statusTone("sleeping")).toBe("waiting");
    expect(memberTone("up")).toBe("done");
    expect(memberTone("awake")).toBe("running");
    expect(memberTone("asleep")).toBe("pending");
  });
});
