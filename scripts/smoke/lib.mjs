export const BASE = "http://localhost:3000";
export const act = async (body) => {
  const r = await fetch(`${BASE}/api/action`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return r.json();
};
export const state = async (hh) => (await fetch(`${BASE}/api/state?householdId=${hh}`)).json();
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function waitFor(hh, pred, label, timeoutMs = 120000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const s = await state(hh);
    if (pred(s)) { console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${label}`); return s; }
    await sleep(500);
  }
  throw new Error(`timeout: ${label}`);
}
export const order = (s, id) => s.orders.find((o) => o.orderId === id);
export const gql = async (query) => (await (await fetch("http://localhost:8288/v0/gql", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query }) })).json());
