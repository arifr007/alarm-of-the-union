import { state, waitFor } from "./lib.mjs";
const hh = "hh-thr-" + Math.random().toString(36).slice(2, 7);
const members = [["dad",0],["mom",100],["grandma",200],["dog",300],["kid-2",500],["kid-1",600]];
const events = members.map(([memberId]) => ({ name: "member.wake", data: { householdId: hh, orderId: "EO-0000", memberId, message: "t" } }));
await fetch("http://localhost:8288/e/test", { method: "POST", body: JSON.stringify(events) });
const s = await waitFor(hh, (s) => Object.values(s.cabinet).filter((m) => m.status === "awake").length === 6, "all awake", 120000);
const t0 = Math.min(...s.log.map((l) => l.at));
for (const l of s.log.slice().reverse()) if (/Primitive (7|10)/.test(l.text)) console.log(((l.at - t0) / 1000).toFixed(1).padStart(5), l.text);
