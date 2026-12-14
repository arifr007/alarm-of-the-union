import { beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.fn();
let householdId = "hh-test-one";

vi.mock("@/lib/redis", () => ({ redis: null }));
vi.mock("@/lib/realtime", () => ({ ping: vi.fn() }));
vi.mock("@/lib/metrics", () => ({ record: vi.fn() }));
vi.mock("@/lib/household", () => ({ household: async () => householdId }));
vi.mock("@/inngest/client", () => ({ inngest: { send: (e: unknown) => send(e) } }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("botid/server", () => ({ checkBotId: vi.fn() }));

const { POST } = await import("@/app/api/action/route");
const { store } = await import("@/lib/store");

let ip = 0;
async function call(body: Record<string, unknown>, headers: Record<string, string> = {}) {
  ip += 1;
  const response = await POST(
    new Request("http://localhost:3000/api/action", {
      method: "POST",
      headers: { "content-type": "application/json", host: "localhost:3000", "x-real-ip": `10.0.0.${ip % 250}`, ...headers },
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, json: (await response.json()) as { ok: boolean; orderId?: string; error?: string } };
}

beforeEach(() => {
  send.mockReset();
  householdId = `hh-${Math.random().toString(16).slice(2)}`;
});

describe("POST /api/action", () => {
  it("refuses requests from another site", async () => {
    const res = await call({ action: "snooze" }, { origin: "https://evil.example" });
    expect(res.status).toBe(403);
    expect(send).not.toHaveBeenCalled();
  });

  it("signs a new order with a random id and an idempotent event", async () => {
    const res = await call({ action: "sign-executive-order" });
    expect(res.json.ok).toBe(true);
    expect(res.json.orderId).toMatch(/^EO-[0-9A-F]{6}$/);
    expect(send.mock.calls[0][0].id).toBe(`${householdId}:${res.json.orderId}:requested`);
  });

  it("stops a double tap from making two orders", async () => {
    const [a, b] = await Promise.all([call({ action: "sign-executive-order" }), call({ action: "sign-executive-order" })]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("only signs an order that waits for a signature in this household", async () => {
    await store.setOrder(householdId, "EO-AAA111", { status: "awaiting-signature" });
    const own = await call({ action: "sign", orderId: "EO-AAA111" });
    expect(own.status).toBe(200);
    expect(send.mock.calls[0][0].data).toMatchObject({ householdId, orderId: "EO-AAA111" });

    householdId = "hh-someone-else";
    const other = await call({ action: "veto", orderId: "EO-AAA111" });
    expect(other.status).toBe(409);
  });

  it("only confirms a member who is awake", async () => {
    await store.setOrder(householdId, "EO-BBB222", { status: "ringing" });
    await store.setMeta(householdId, "currentOrderId", "EO-BBB222");
    await store.setMember(householdId, "dad", { status: "asleep" });
    expect((await call({ action: "got-up", orderId: "EO-BBB222", memberId: "dad" })).status).toBe(409);
  });

  it("marks the whole house up when Dad gets up", async () => {
    await store.setOrder(householdId, "EO-CCC333", { status: "waking" });
    await store.setMeta(householdId, "currentOrderId", "EO-CCC333");
    await store.setMember(householdId, "dad", { status: "awake" });
    await store.setMember(householdId, "kid-1", { status: "awake" });
    const res = await call({ action: "got-up", orderId: "EO-CCC333", memberId: "dad" });
    expect(res.status).toBe(200);
    const state = await store.read(householdId);
    expect(state.cabinet["kid-1"].status).toBe("up");
    expect(state.orders[0].status).toBe("done");
  });

  it("rejects unknown actions", async () => {
    expect((await call({ action: "launch" })).status).toBe(400);
  });

  it("slows down a flood of taps", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 95; i++) statuses.push((await call({ action: "nope" })).status);
    expect(statuses.at(-1)).toBe(429);
  });
});
