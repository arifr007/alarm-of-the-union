import { act, state, waitFor, order, sleep } from "./lib.mjs";
const newHh = (p) => `hh-${p}-` + Math.random().toString(36).slice(2, 7);
const prims = (s, ns) => ns.map((n) => `  P${n} ${s.primitives[n]?.status ?? "pending"}: ${s.primitives[n]?.note ?? ""}`).join("\n");

const scenarios = {
  async chaos() {
    const hh = newHh("chaos"); const t0 = Date.now();
    const { orderId } = await act({ action: "sign-executive-order", householdId: hh, chaos: true });
    let sawRetry = false;
    let s = await waitFor(hh, (s) => { if (s.primitives[1]?.status === "retrying") sawRetry = true; return order(s, orderId)?.status === "awaiting-signature"; }, "chaos: awaiting signature", 300000);
    console.log("chaos: saw P1 retrying state while polling:", sawRetry);
    await act({ action: "sign", householdId: hh, orderId });
    let saw429 = false;
    s = await waitFor(hh, (s) => { if (s.primitives[2]?.status === "retrying") saw429 = true; return s.cabinet.dad?.status === "awake"; }, "chaos: dad awake", 300000);
    console.log("chaos: saw P2 retrying (429):", saw429, "total s:", (Date.now() - t0) / 1000);
    console.log(s.log.slice().reverse().filter((l) => /fogged|429|Weather/.test(l.text)).map((l) => "  " + new Date(l.at).toISOString().slice(14, 23) + " " + l.text).join("\n"));
  },
  async veto() {
    const hh = newHh("veto");
    const { orderId } = await act({ action: "sign-executive-order", householdId: hh });
    await waitFor(hh, (s) => order(s, orderId)?.status === "awaiting-signature", "veto: awaiting");
    await act({ action: "veto", householdId: hh, orderId });
    const s = await waitFor(hh, (s) => order(s, orderId)?.status === "vetoed", "veto: vetoed", 60000);
    console.log("veto:\n" + prims(s, [2, 4, 6]) + "\n  order note: " + order(s, orderId).note);
  },
  async snow() {
    const hh = newHh("snow");
    const { orderId } = await act({ action: "sign-executive-order", householdId: hh });
    await waitFor(hh, (s) => order(s, orderId)?.status === "awaiting-signature", "snow: awaiting");
    await act({ action: "sign", householdId: hh, orderId });
    await waitFor(hh, (s) => order(s, orderId)?.status === "sleeping", "snow: sleeping");
    await sleep(3000);
    await act({ action: "snow-day", householdId: hh });
    const s = await waitFor(hh, (s) => order(s, orderId)?.status === "cancelled", "snow: cancelled", 60000);
    await sleep(35000);
    const s2 = await state(hh);
    console.log("snow:\n" + prims(s2, [5, 6, 7, 9]) + "\n  dad: " + JSON.stringify(s2.cabinet.dad) + "\n  order: " + order(s2, orderId).status);
  },
  async lane() {
    const t0 = Date.now();
    const run = async (tag) => {
      const hh = newHh(tag);
      const { orderId } = await act({ action: "sign-executive-order", householdId: hh });
      const second = await act({ action: "sign-executive-order", householdId: hh });
      console.log(`lane ${tag}: second order while one is open -> ${second.error}`);
      await waitFor(hh, (s) => order(s, orderId)?.status === "awaiting-signature", `lane ${tag}: awaiting`);
      await act({ action: "sign", householdId: hh, orderId });
      await waitFor(hh, (s) => s.cabinet.dad?.status === "awake", `lane ${tag}: dad awake`, 120000);
    };
    await Promise.all([run("a"), run("b")]);
    console.log("lane: both households done in s:", (Date.now() - t0) / 1000);
  },
  async snooze() {
    const hh = newHh("snooze");
    for (let i = 0; i < 10; i++) { await act({ action: "snooze", householdId: hh }); await sleep(150); }
    const s = await waitFor(hh, (s) => s.meta.snoozesCounted, "snooze: counted", 30000);
    await sleep(8000);
    const s2 = await state(hh);
    console.log(`snooze: taps=${s2.meta.snoozeTaps} counted=${s2.meta.snoozesCounted}\n` + prims(s2, [8]) + "\n  press: " + JSON.stringify(s2.press));
  },
  async silence() {
    const hh = newHh("silence"); const t0 = Date.now();
    const { orderId } = await act({ action: "sign-executive-order", householdId: hh });
    const s = await waitFor(hh, (s) => order(s, orderId)?.status === "vetoed-by-silence", "silence: vetoed by silence", 200000);
    console.log("silence after s:", (Date.now() - t0) / 1000, "\n" + prims(s, [4, 6]));
  },
};
const names = process.argv.slice(2);
await Promise.all(names.map((n) => scenarios[n]().catch((e) => console.log(n, "FAILED", e.message))));
