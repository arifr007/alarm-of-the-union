"use client";

import Board from "../dashboard/Board";
import "../dashboard/dashboard.css";

const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const r = (a: number, b: number) => Math.round(a + rnd() * (b - a));

function fake(range: string) {
  const hours = range === "1h" ? 1 : range === "7d" ? 168 : 24;
  const step = hours === 1 ? 60_000 : 3_600_000;
  const count = hours === 1 ? 61 : hours + 1;
  const end = Math.floor(Date.now() / step) * step;
  const timeline = Array.from({ length: count }, (_, i) => {
    const at = new Date(end - (count - 1 - i) * step);
    const wave = Math.max(0, Math.sin(((at.getUTCHours() + 7) / 24) * Math.PI * 2 - 1.2) + 0.6);
    const requests = r(0, 12 * wave);
    const errors = requests ? r(0, 1.2) : 0;
    const orders = Math.round(requests / 4);
    return { at: at.toISOString(), requests, errors, households: Math.min(requests, r(0, 4)), p50: requests ? r(70, 140) : null, p95: requests ? r(200, 520) : null, orders, signed: Math.round(orders * 0.7), vetoed: orders - Math.round(orders * 0.7) > 0 ? 1 : 0, snowDays: rnd() < 0.05 ? 1 : 0, runs: requests, runFailures: errors, retries: r(0, 1.4) };
  });
  const sum = (k: string) => timeline.reduce((a, p) => a + Number((p as Record<string, unknown>)[k] ?? 0), 0);
  const totals = { requests: sum("requests"), requestErrors: sum("errors"), serverErrors: 1, botBlocks: 0, households: Math.ceil(sum("orders") / 3), orders: sum("orders"), runs: sum("runs"), runFailures: sum("runFailures"), retries: sum("retries"), serviceCalls: sum("requests") * 2, serviceErrors: sum("retries"), p50: 98, p95: 340 };
  const o = totals.orders;
  return {
    range, generatedAt: new Date().toISOString(), totals,
    previous: { ...totals, orders: Math.round(o * 0.7), requests: Math.round(totals.requests * 0.6), requestErrors: 2, households: Math.round(totals.households * 0.8), p95: 360 },
    timeline,
    journey: { requested: o, drafted: o, signed: Math.round(o * 0.7), rang: Math.round(o * 0.62), cabinet: Math.round(o * 0.62), dadUp: Math.round(o * 0.35), vetoed: Math.round(o * 0.14), silent: Math.round(o * 0.16), snowDays: Math.round(o * 0.08) },
    decisions: { samples: Math.round(o * 0.84), median: 18, p90: 70, buckets: [{ label: "Under 10 s", count: 37 }, { label: "10 to 30 s", count: 55 }, { label: "30 to 60 s", count: 20 }, { label: "Over 1 min", count: 23 }] },
    wakeUp: { samples: 56, median: 68 },
    experiment: [{ variant: "Drill Sergeant", orders: 68, rang: 41, dadUp: 26 }, { variant: "Gentle Morning Show", orders: 92, rang: 60, dadUp: 30 }],
    heatmap: Array.from({ length: 7 * 24 }, (_, i) => ({ day: Math.floor(i / 24) + 1, hour: i % 24, count: Math.max(0, r(-6, 9) + (i % 24 > 5 && i % 24 < 9 ? 6 : 0)) })),
    botChecks: [{ check: "unavailable", count: totals.requests - 9 }, { check: "not recorded", count: 9 }],
    actions: [["sign-executive-order", 160, 0, 180, 390], ["snooze", 210, 0, 80, 140], ["sign", 120, 2, 95, 210], ["got-up", 70, 3, 110, 1900], ["veto", 22, 0, 90, 160], ["snow-day", 12, 0, 88, 120]].map(([name, calls, errors, p50, p95]) => ({ name, calls, errors, p50, p95 })),
    functions: [["executive-order", 120, 22, 4, 58000, 131000], ["wake-member", 404, 0, 0, 5200, 8800], ["compose-wake-message", 160, 0, 0, 1800, 2900]].map(([name, completed, failed, retries, p50, p95]) => ({ name, completed, failed, retries, p50, p95 })),
    steps: [["compose-wake-message/write-drill-sergeant", 68, 0, 0, 900, 1480], ["executive-order/check-weather", 160, 40, 0, 520, 860], ["executive-order/check-calendar", 160, 0, 0, 480, 850], ["ring-speaker/ring", 101, 32, 0, 160, 290], ["executive-order/file-executive-order", 160, 0, 0, 40, 60]].map(([name, ok, retries, failed, p50, p95]) => ({ name, ok, retries, failed, p50, p95 })),
    services: [["bedroom-door", 404, 0, 70, 115, 140], ["weather", 200, 40, 520, 828, 990], ["calendar", 160, 0, 480, 852, 900], ["speechwriter", 160, 0, 900, 1436, 1500], ["speaker-gateway", 133, 32, 160, 290, 300]].map(([name, calls, errors, p50, p95, max]) => ({ name, calls, errors, p50, p95, max })),
    failures: Array.from({ length: 14 }, (_, i) => [
      { kind: "service", name: "weather", status: "error", order_id: `EO-${1100 + i}`, message: "Weather service is fogged in (503). Try again." },
      { kind: "step", name: "ring-speaker/ring", status: "retrying", order_id: `EO-${1100 + i}`, message: "Speaker Gateway: 429, busy" },
      { kind: "run", name: "executive-order", status: "failed", order_id: `EO-${1100 + i}`, message: "Vetoed by the First Lady" },
      { kind: "request", name: "got-up", status: "500", order_id: `EO-${1100 + i}`, message: null },
    ][i % 4]).map((f, i) => ({ ...f, at: new Date(Date.now() - i * 1_700_000).toISOString() })),
  };
}

if (typeof window !== "undefined") {
  const real = window.fetch.bind(window);
  window.fetch = async (url, opts) => {
    const u = new URL(String(url), location.href);
    if (u.pathname === "/dashboard/data") return new Response(JSON.stringify(fake(u.searchParams.get("range") ?? "24h")), { headers: { "content-type": "application/json" } });
    return real(url, opts);
  };
}

export default function Preview() {
  return <Board timeZone="Asia/Jakarta" botOff />;
}
