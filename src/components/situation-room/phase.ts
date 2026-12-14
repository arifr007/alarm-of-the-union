import { WAKE_STATUSES, isStale } from "@/lib/orders";
import type { HouseholdState, OrderState, PressEntry } from "@/lib/store";
import { ORDER_LABELS } from "./labels";

export type State = HouseholdState & {
  household: string;
  settings: { APPROVAL_TIMEOUT: string; ALARM_DELAY_SECONDS: string; REACTION_TIMEOUT: string; store: string };
};

export type Phase = "start" | "drafting" | "sign" | "sent" | "sleep" | "wake" | "done";

export function phaseOf(current: OrderState | undefined, decided: string, dadStatus: string | undefined, now: number): Phase {
  if (!current) return "start";
  const s = current.status;
  if (isStale(current, now)) return "start";
  if (s === "queued" || s === "running") return "drafting";
  if (s === "awaiting-signature") return decided === current.orderId ? "sent" : "sign";
  if (s === "sleeping") return "sleep";
  if (WAKE_STATUSES.includes(s)) return dadStatus === "up" ? "done" : "wake";
  return "start";
}

export function headline(
  phase: Phase,
  current: OrderState | undefined,
  secondsLeft: number,
  woke: number,
  total: number,
  dadStatus: string | undefined,
  now: number,
) {
  if (phase === "drafting") return "The Oval Office is drafting your order.";
  if (phase === "sign") return "Sign or Veto as the First Lady. Silence counts as a veto.";
  if (phase === "sent") return "Your answer is on its way.";
  if (phase === "sleep") return `Signed. The alarm rings in ${secondsLeft}s. Mash Snooze to try Debounce, or press Snow Day to cancel.`;
  if (phase === "wake")
    return dadStatus === "awake" ? "Dad is finally awake. Press Dad got up." : `The alarm is ringing. Waking the cabinet, ${woke} of ${total} awake so far.`;
  if (phase === "done") return "Dad is up. The union is awake! Run it again, or try Chaos mode.";
  if (!current) return "Press the big red button to send an Executive Order to the Oval Office.";
  if (isStale(current, now)) return `Order ${current.orderId} went quiet. Start a new one.`;
  return `Order ${current.orderId} ended: ${(ORDER_LABELS[current.status] ?? current.status).toLowerCase()}. Press the big red button to try again.`;
}

export function parseDuration(value: string): number {
  const match = /^(\d+)\s*(s|m|h|d)?$/.exec(value.trim());
  if (!match) return 120_000;
  const unit = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2] ?? "s"] ?? 1000;
  return Number(match[1]) * unit;
}

export function groupBatches(press: PressEntry[]) {
  const map = new Map<string, PressEntry[]>();
  for (const e of press) map.set(e.batch, [...(map.get(e.batch) ?? []), e]);
  return [...map.entries()].reverse().map(([batch, entries]) => ({ batch, entries }));
}

export function statusTone(status: string) {
  if (["done"].includes(status)) return "done";
  if (["vetoed", "vetoed-by-silence", "failed"].includes(status)) return "failed";
  if (status === "cancelled") return "cancelled";
  if (["awaiting-signature", "sleeping", "queued"].includes(status)) return "waiting";
  return "running";
}

export function memberTone(status: string) {
  if (status === "up") return "done";
  if (status === "awake") return "running";
  if (status === "waking") return "retrying";
  if (status === "queued" || status === "speaker-queued") return "waiting";
  return "pending";
}
