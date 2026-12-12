"use client";

import { sendGAEvent, sendGTMEvent } from "@next/third-parties/google";
import { useCallback, useEffect, useRef, useState } from "react";
import { CABINET } from "../lib/cabinet";
import type { HouseholdState, OrderState } from "../lib/store";
import { PRIMITIVES } from "./primitives";

type State = HouseholdState & {
  settings: { APPROVAL_TIMEOUT: string; ALARM_DELAY_SECONDS: string; REACTION_TIMEOUT: string; store: string };
};

const OPEN = ["queued", "running", "awaiting-signature", "sleeping", "ringing"];
const STALE_AFTER_MS = 15 * 60 * 1000;
const STEPS = ["Press the red button", "Sign as the First Lady", "Wait for the alarm", "Press Got up on Dad"];

const PRIMITIVE_LABELS: Record<string, string> = {
  pending: "Not yet",
  running: "Working",
  waiting: "Waiting",
  retrying: "Retrying",
  done: "Done",
  failed: "Stopped",
  cancelled: "Cancelled",
};

const MEMBER_LABELS: Record<string, string> = {
  asleep: "Asleep",
  queued: "In line",
  waking: "Knocking",
  "speaker-queued": "Waiting for speaker",
  awake: "Awake",
  up: "Out of bed",
  "sleeping-in": "Sleeping in",
};

const ORDER_LABELS: Record<string, string> = {
  queued: "Waiting for the Secret Service lane",
  running: "In the Oval Office",
  "awaiting-signature": "Awaiting the First Lady's signature",
  sleeping: "Signed and sleeping until 6:30",
  ringing: "Ringing!",
  done: "The alarm rang",
  vetoed: "Vetoed",
  "vetoed-by-silence": "Vetoed by silence",
  cancelled: "Cancelled: snow day",
  failed: "Failed",
};

const HOUSEHOLD_KEY = "aotu-household";

function newHouseholdId(): string {
  const id = `hh-${Math.random().toString(36).slice(2, 10)}`;
  window.localStorage.setItem(HOUSEHOLD_KEY, id);
  return id;
}

function householdId(): string {
  return window.localStorage.getItem(HOUSEHOLD_KEY) ?? newHouseholdId();
}

export default function SituationRoom() {
  const [hh, setHh] = useState("");
  const [state, setState] = useState<State | null>(null);
  const [chaos, setChaos] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [taps, setTaps] = useState(0);
  const [decided, setDecided] = useState("");
  const lastActive = useRef(Date.now());

  useEffect(() => setHh(householdId()), []);

  const refresh = useCallback(async () => {
    if (!hh) return;
    const res = await fetch(`/api/state?householdId=${hh}`, { cache: "no-store" });
    if (res.ok) setState(await res.json());
  }, [hh]);

  useEffect(() => {
    if (!hh) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (document.visibilityState === "visible") await refresh().catch(() => {});
      const idle = Date.now() - lastActive.current > 90_000;
      timer = setTimeout(tick, idle ? 6000 : 1500);
    };
    tick();
    return () => clearTimeout(timer);
  }, [hh, refresh]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    lastActive.current = Date.now();
    setError("");
    const tagId = process.env.NEXT_PUBLIC_GA_ID;
    if (tagId?.startsWith("GTM-")) sendGTMEvent({ event: action, chaos: Boolean(extra.chaos) });
    if (tagId?.startsWith("G-")) sendGAEvent("event", action, { chaos: Boolean(extra.chaos) });
    const res = await fetch("/api/action", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, householdId: hh, ...extra }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) setError(body.error ?? "Something went wrong in the West Wing.");
    refresh().catch(() => {});
  };

  const orders = state?.orders ?? [];
  const current: OrderState | undefined =
    orders.find((o) => o.orderId === state?.meta.currentOrderId) ?? orders[orders.length - 1];
  const anyOpen = orders.some((o) => OPEN.includes(o.status));
  const blocking = orders.find((o) => OPEN.includes(o.status) && now - o.updatedAt < STALE_AFTER_MS);
  if (anyOpen) lastActive.current = Date.now();

  const primitive = (n: number) => {
    if (n === 11) {
      const press = state?.press ?? [];
      const last = press[press.length - 1];
      return last
        ? { status: "done", note: `Batch ${last.batch}: ${last.batchSize} headline${last.batchSize === 1 ? "" : "s"}, one database write.` }
        : { status: "pending", note: "" };
    }
    return state?.primitives[String(n)] ?? { status: "pending", note: "" };
  };

  const cabinet = CABINET.map((m) => ({ ...m, ...(state?.cabinet[m.id] ?? { status: "asleep", note: "" }) })).sort(
    (a, b) => ((a as { position?: number }).position ?? 99) - ((b as { position?: number }).position ?? 99),
  );

  const pressBatches = groupBatches(state?.press ?? []);
  const approvalMs = parseDuration(state?.settings.APPROVAL_TIMEOUT ?? "2m");
  const approvalLeft =
    current?.status === "awaiting-signature" ? Math.max(0, Math.ceil((current.updatedAt + approvalMs - now) / 1000)) : null;
  const secondsLeft = current?.alarmAt ? Math.max(0, Math.ceil((Date.parse(current.alarmAt) - now) / 1000)) : null;
  const awaiting = current?.status === "awaiting-signature" && decided !== current.orderId;
  const dadStatus = state?.cabinet.dad?.status;
  const lit = PRIMITIVES.filter((p) => primitive(p.n).status === "done").length;
  const move = nextMove(current, awaiting, approvalLeft, secondsLeft, dadStatus);

  const freshHousehold = () => {
    setState(null);
    setError("");
    setTaps(0);
    setHh(newHouseholdId());
  };

  return (
    <main>
      <header className="masthead">
        <div className="seal" aria-hidden>
          ★
        </div>
        <div>
          <p className="kicker">The Republic of the Household presents</p>
          <h1>The Alarm of the Union</h1>
          <p className="subtitle">
            One simple job: ring a wake-up alarm at 6:30 a.m. Done the way a federal government would do it, with all
            twelve Inngest primitives.
          </p>
        </div>
      </header>

      <section className="next" aria-live="polite">
        <ol className="steps">
          {STEPS.map((label, i) => (
            <li key={label} className={i < move.step ? "past" : i === move.step ? "now" : ""}>
              <span className="dot">{i < move.step ? "✓" : i + 1}</span>
              {label}
            </li>
          ))}
        </ol>
        <p className="next-text">
          <strong>Your move:</strong> {move.text}
        </p>
      </section>

      {error && <p className="error">{error}</p>}

      <section className="grid">
        <div className="column">
          <div className="panel oval">
            <h2>The Oval Office</h2>
            <button className="big-red" onClick={() => act("sign-executive-order", { chaos })} disabled={!hh || !!blocking}>
              Sign Executive Order 0630
            </button>
            {blocking && (
              <p className="muted small center">
                Order {blocking.orderId} is still open. Finish it, or declare a Snow Day, to start another.
              </p>
            )}
            <label className="chaos">
              <input type="checkbox" checked={chaos} onChange={(e) => setChaos(e.target.checked)} />
              <span>
                <strong>Chaos mode:</strong> two services fail once on purpose, so you can watch Inngest retry just those
                steps.
              </span>
            </label>

            {current ? (
              <div className="order">
                <div className="order-head">
                  <span className="order-id">Executive Order {current.orderId}</span>
                  <span className={`pill ${statusTone(current.status)}`}>{ORDER_LABELS[current.status] ?? current.status}</span>
                </div>
                <p className="muted">{current.note}</p>
                {current.status === "sleeping" && secondsLeft !== null && (
                  <p className="countdown">
                    Alarm in <strong>{secondsLeft}s</strong>
                  </p>
                )}
                {current.message && (
                  <blockquote>
                    “{current.message}”<cite>{current.variant === "drill-sergeant" ? "Drill Sergeant" : "Gentle Morning Show"}</cite>
                  </blockquote>
                )}
              </div>
            ) : (
              <p className="muted">No orders yet. Press the big red button to begin.</p>
            )}
          </div>

          <div className={`panel${awaiting ? " attention" : ""}`}>
            <h2>The First Lady</h2>
            <p className="muted">
              You play Mom. Nothing rings without her signature. She has {state?.settings.APPROVAL_TIMEOUT ?? "2m"} to
              decide, or the order is vetoed by silence.
            </p>
            {awaiting && approvalLeft !== null && (
              <p className="countdown">
                An Executive Order awaits your pen. <strong>{approvalLeft}s</strong> left.
              </p>
            )}
            {current?.status === "awaiting-signature" && !awaiting && <p className="muted">Sent to the Oval Office.</p>}
            <div className="row">
              <button
                className="gold"
                disabled={!awaiting}
                onClick={() => {
                  if (!current) return;
                  setDecided(current.orderId);
                  act("sign", { orderId: current.orderId });
                }}
              >
                Sign
              </button>
              <button
                className="outline"
                disabled={!awaiting}
                onClick={() => {
                  if (!current) return;
                  setDecided(current.orderId);
                  act("veto", { orderId: current.orderId });
                }}
              >
                Veto
              </button>
            </div>
          </div>

          <div className={`panel${current?.status === "sleeping" ? " attention" : ""}`}>
            <h2>Emergency powers</h2>
            <p className="muted small">Snow Day cancels a sleeping alarm. Snooze taps close together count as one.</p>
            <div className="row">
              <button className="snow" onClick={() => act("snow-day")} disabled={!hh}>
                ❄ Declare a Snow Day
              </button>
              <button
                className="snooze"
                disabled={!hh}
                onClick={() => {
                  setTaps((t) => t + 1);
                  act("snooze");
                }}
              >
                Snooze
              </button>
            </div>
            <p className="muted small">
              Mash Snooze as fast as you like. Taps this visit: {taps}. Taps on record:{" "}
              {state?.meta.snoozeTaps ?? 0}. Snoozes actually counted: {state?.meta.snoozesCounted ?? 0}.
            </p>
          </div>
        </div>

        <div className="column wide">
          <div className="panel">
            <h2 className="with-count">
              The twelve primitives <span className="count">{lit} of 12 done</span>
            </h2>
            <ol className="primitives">
              {PRIMITIVES.map((p) => {
                const s = primitive(p.n);
                return (
                  <li key={p.n} className={`card ${s.status}`}>
                    <div className="card-head">
                      <span className="card-title">
                        Primitive {p.n}: {p.name}
                      </span>
                      <span className={`pill ${s.status}`}>{PRIMITIVE_LABELS[s.status] ?? s.status}</span>
                    </div>
                    <p className="explain">{p.explain}</p>
                    {s.note ? <p className="note">{s.note}</p> : <p className="try">Try it: {p.tryIt}</p>}
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      <section className="grid">
        <div className={`panel${dadStatus === "awake" ? " attention" : ""}`}>
          <h2>The cabinet</h2>
          <p className="muted small">Woken one at a time, kids first and Dad last.</p>
          <ul className="cabinet">
            {cabinet.map((m) => (
              <li key={m.id}>
                <span className="position">{(m as { position?: number }).position ?? "·"}</span>
                <span className="who">
                  <strong>{m.name}</strong>
                  <span className="muted small">
                    {m.title} · priority {m.priority > 0 ? "+" : ""}
                    {m.priority}
                  </span>
                </span>
                <span className={`pill ${memberTone(m.status)}`}>{MEMBER_LABELS[m.status] ?? m.status}</span>
                {m.status === "awake" && current && (
                  <button className="tiny" onClick={() => act("got-up", { memberId: m.id, orderId: current.orderId })}>
                    Got up
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div className="panel">
          <h2>Press briefing</h2>
          <p className="muted small">Published in batches. Each batch is one database write.</p>
          {pressBatches.length === 0 && <p className="muted">No statements yet.</p>}
          {pressBatches.map((b) => (
            <div key={b.batch} className="batch">
              <div className="batch-head">
                Batch {b.batch} · {b.entries.length} headline{b.entries.length === 1 ? "" : "s"} · 1 write
              </div>
              <ul>
                {b.entries.map((e, i) => (
                  <li key={i}>{e.headline}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="panel">
          <h2>Chief of Staff's notes</h2>
          <ul className="log">
            {(state?.log ?? []).map((l, i) => (
              <li key={i}>
                <time>{new Date(l.at).toLocaleTimeString("en-US")}</time> {l.text}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <footer>
        <p className="muted small">
          Primitive 12 scores each A/B variant in the Inngest Cloud dashboard, under experiments.{" "}
          {state && (
            <>
              Demo settings: approval window {state.settings.APPROVAL_TIMEOUT}, alarm{" "}
              {state.settings.ALARM_DELAY_SECONDS === "real" ? "at 6:30 a.m." : `${state.settings.ALARM_DELAY_SECONDS}s after signing`}.{" "}
            </>
          )}
          No real politicians were harmed, or involved.
        </p>
        <div className="row footer-row">
          <span className="muted small">Your household: {hh}</span>
          <button className="tiny outline-light" onClick={freshHousehold} disabled={!hh}>
            Start a fresh household
          </button>
        </div>
      </footer>
    </main>
  );
}

function nextMove(
  current: OrderState | undefined,
  awaiting: boolean,
  approvalLeft: number | null,
  secondsLeft: number | null,
  dadStatus: string | undefined,
): { step: number; text: string } {
  const status = current?.status;
  if (!current) return { step: 0, text: "Press the big red button to send an Executive Order to the Oval Office." };
  if (status === "queued" || status === "running")
    return { step: 1, text: "The Oval Office is drafting the order. The First Lady's Sign button lights up in a few seconds." };
  if (status === "awaiting-signature")
    return awaiting
      ? { step: 1, text: `Sign or Veto as the First Lady. ${approvalLeft ?? 0}s left before silence counts as a veto.` }
      : { step: 1, text: "Your answer is on its way to the Oval Office." };
  if (status === "sleeping")
    return { step: 2, text: `The alarm rings in ${secondsLeft ?? 0}s. Press Snow Day to cancel it, or mash Snooze.` };
  if (status === "ringing" || status === "done") {
    if (dadStatus === "up") return { step: 4, text: "All done. Run it again, or turn on Chaos mode to watch the retries." };
    if (dadStatus === "awake") return { step: 3, text: "Dad is awake. Press Got up next to his name." };
    return { step: 3, text: "The cabinet is waking one at a time, Dad last. Wait until Dad shows Awake." };
  }
  return {
    step: 0,
    text: `Order ${current.orderId} ended: ${ORDER_LABELS[status ?? ""]?.toLowerCase() ?? status}. Press the big red button to try again.`,
  };
}

function parseDuration(value: string): number {
  const match = /^(\d+)\s*(s|m|h|d)?$/.exec(value.trim());
  if (!match) return 120_000;
  const unit = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2] ?? "s"] ?? 1000;
  return Number(match[1]) * unit;
}

function groupBatches(press: State["press"]) {
  const map = new Map<string, State["press"]>();
  for (const e of press) map.set(e.batch, [...(map.get(e.batch) ?? []), e]);
  return [...map.entries()].reverse().map(([batch, entries]) => ({ batch, entries }));
}

function statusTone(status: string) {
  if (["done"].includes(status)) return "done";
  if (["vetoed", "vetoed-by-silence", "failed"].includes(status)) return "failed";
  if (status === "cancelled") return "cancelled";
  if (["awaiting-signature", "sleeping", "queued"].includes(status)) return "waiting";
  return "running";
}

function memberTone(status: string) {
  if (status === "up") return "done";
  if (status === "awake") return "running";
  if (status === "waking") return "retrying";
  if (status === "queued" || status === "speaker-queued") return "waiting";
  return "pending";
}
