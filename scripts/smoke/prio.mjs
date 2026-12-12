import { state, waitFor } from "./lib.mjs";
const hh = "hh-prio-" + Math.random().toString(36).slice(2, 7);
const members = [["dad",0],["mom",100],["grandma",200],["dog",300],["kid-2",500],["kid-1",600]];
const order = process.argv[2] === "shuffle" ? members.sort(() => Math.random() - 0.5) : members;
const events = order.map(([memberId, priority]) => ({ name: "member.wake", data: { householdId: hh, orderId: "EO-0000", memberId, priority, message: "test" } }));
await fetch("http://localhost:8288/e/test", { method: "POST", body: JSON.stringify(events) });
const s = await waitFor(hh, (s) => Object.values(s.cabinet).filter((m) => m.status === "awake").length === 6, "all awake", 120000);
console.log("sent:", order.map((m) => m[0]).join(" "));
console.log("woke:", Object.entries(s.cabinet).sort((a, b) => a[1].position - b[1].position).map(([id]) => id).join(" "));
