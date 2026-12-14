import type { Point, Range } from "@/lib/dashboard";

export type Delta = { text: string; tone: "up" | "down" | "flat" | "bad" | "good" };

export function delta(cur: number, prev: number, lowerIsBetter = false, unit = "%"): Delta {
  if (!prev && !cur) return { text: "No change", tone: "flat" };
  if (!prev) return { text: "Up from 0", tone: lowerIsBetter ? "bad" : "up" };
  const change = unit === "%" ? Math.round(((cur - prev) / prev) * 100) : Math.round((cur - prev) * 10) / 10;
  if (!change) return { text: "No change", tone: "flat" };
  const better = lowerIsBetter ? change < 0 : change > 0;
  const tone = lowerIsBetter ? (better ? "good" : "bad") : better ? "up" : "down";
  return { text: `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}${unit} vs before`, tone };
}

export function makeFormat(timeZone: string, range: Range) {
  const point = new Intl.DateTimeFormat("en-US", range === "7d" ? { weekday: "short", hour: "numeric", timeZone } : { hour: "numeric", minute: "2-digit", timeZone });
  const clock = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone });
  const full = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "medium", timeZone });
  return {
    zone: timeZone.split("/").pop()?.replace("_", " ") ?? timeZone,
    point: (iso: string) => point.format(new Date(iso)),
    clock: (iso: string) => clock.format(new Date(iso)),
    full: (iso: string) => full.format(new Date(iso)),
  };
}

export function n(value: unknown) {
  return new Intl.NumberFormat("en-US", { notation: Number(value) >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(Number(value ?? 0));
}

export function ms(value: unknown) {
  if (value === null || value === undefined) return "–";
  const v = Number(value);
  return v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`;
}

export function secs(value: number | null) {
  if (value === null) return "–";
  return value >= 90 ? `${Math.round(value / 60)} min` : `${value} s`;
}

export function pct(part: number, whole: number) {
  return whole ? `${Math.round((part / whole) * 100)}%` : "–";
}

export function plural(count: number, word: string) {
  return `${n(count)} ${word}${count === 1 ? "" : "s"}`;
}

export function label(value: string) {
  const s = value.replace(/[-_/]/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function tone(status: string) {
  if (status === "retrying" || status === "429") return "warn";
  return "bad";
}

export function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  return s < 10 ? "just now" : s < 60 ? `${s} s ago` : `${Math.round(s / 60)} min ago`;
}

export type Fmt = ReturnType<typeof makeFormat>;

export function withOk(tl: Point[]) {
  return tl.map((x) => ({ ...x, ok: Math.max(0, x.requests - x.errors) }));
}

