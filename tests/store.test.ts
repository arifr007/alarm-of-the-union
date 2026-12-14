import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/redis", () => ({ redis: null }));
vi.mock("@/lib/realtime", () => ({ ping: vi.fn() }));

const { guard, store, storeKind } = await import("@/lib/store");

describe("memory store", () => {
  it("runs without Redis", () => {
    expect(storeKind).toBe("in-memory");
  });

  it("lets only one caller claim a lock", async () => {
    expect(await guard.claim("order:test", 5)).toBe(true);
    expect(await guard.claim("order:test", 5)).toBe(false);
  });

  it("counts hits inside a window", async () => {
    expect(await guard.hit("ip:1", 60)).toBe(1);
    expect(await guard.hit("ip:1", 60)).toBe(2);
    expect(await guard.hit("ip:2", 60)).toBe(1);
  });

  it("keeps each household separate", async () => {
    await store.setOrder("hh-a", "EO-AAA111", { status: "sleeping" });
    await store.setMember("hh-a", "dad", { status: "awake" });
    expect((await store.read("hh-a")).orders.map((o) => o.orderId)).toEqual(["EO-AAA111"]);
    expect((await store.read("hh-b")).orders).toEqual([]);
    expect((await store.read("hh-b")).cabinet).toEqual({});
  });
});
