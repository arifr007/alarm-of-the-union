"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CABINET } from "../lib/cabinet";
import type { HouseholdState, OrderState } from "../lib/store";
import { PRIMITIVES } from "./primitives";

type State = HouseholdState & {
  settings: { APPROVAL_TIMEOUT: string; ALARM_DELAY_SECONDS: string; REACTION_TIMEOUT: string; store: string };
};

const OPEN = ["queued", "running", "awaiting-signature", "sleeping", "ringing"];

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

function householdId(): string {
  const key = "aotu-household";
  let id = window.localStorage.getItem(key);
  if (!id) {
    id = `hh-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(key, id);
  }
  return id;
}

export default function SituationRoom() {
  const [hh, setHh] = useState("");
  const [state, setState] = useState<State | null>(null);
  const [chaos, setChaos] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [taps, setTaps] = useState(0);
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

      <ol className="howto">
        <li>1. Press the big red button.</li>
        <li>2. Sign the order as the First Lady.</li>
        <li>3. Wait {state?.settings.ALARM_DELAY_SECONDS === "real" ? "until 6:30 a.m." : `${state?.settings.ALARM_DELAY_SECONDS ?? 30} seconds`}, or declare a Snow Day.</li>
        <li>4. Watch the cabinet wake up, then press "Got up" on Dad.</li>
      </ol>

      {error && <p className="error">{error}</p>}

      <section className="grid">
        <div className="column">
          <div className="panel oval">
            <h2>The Oval Office</h2>
            <button className="big-red" onClick={() => act("sign-executive-order", { chaos })} disabled={!hh}>
              Sign Executive Order 0630
            </button>
            <label className="chaos">
              <input type="checkbox" checked={chaos} onChange={(e) => setChaos(e.target.checked)} />
              <span>
                <strong>Chaos mode.</strong> The weather service fails once and the Speaker Gateway answers "429, busy"
                once.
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

          <div className={`panel${current?.status === "awaiting-signature" ? " attention" : ""}`}>
            <h2>The First Lady</h2>
            <p className="muted">
              You play Mom. Nothing rings without her signature. She has {state?.settings.APPROVAL_TIMEOUT ?? "2m"} to
              decide, or the order is vetoed by silence.
            </p>
            {current?.status === "awaiting-signature" && approvalLeft !== null && (
              <p className="countdown">
                An Executive Order awaits your pen. <strong>{approvalLeft}s</strong> left.
              </p>
            )}
            <div className="row">
              <button
                className="gold"
                disabled={current?.status !== "awaiting-signature"}
                onClick={() => current && act("sign", { orderId: current.orderId })}
              >
                Sign
              </button>
              <button
                className="outline"
                disabled={current?.status !== "awaiting-signature"}
                onClick={() => current && act("veto", { orderId: current.orderId })}
              >
                Veto
              </button>
            </div>
          </div>

          <div className="panel">
            <h2>Emergency powers</h2>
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
            <h2>The twelve primitives</h2>
            <ol className="primitives">
              {PRIMITIVES.map((p) => {
                const s = primitive(p.n);
                return (
                  <li key={p.n} className={`card ${s.status}`}>
                    <div className="card-head">
                      <span className="card-title">
                        Primitive {p.n}: {p.name}
                      </span>
                      <span className={`pill ${s.status}`}>{s.status}</span>
                    </div>
                    <p className="explain">{p.explain}</p>
                    {s.note && <p className="note">{s.note}</p>}
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      <section className="grid">
        <div className="panel">
          <h2>The cabinet</h2>
          <p className="muted small">Woken one at a time, in order of rank.</p>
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
                <span className={`pill ${memberTone(m.status)}`}>{m.status}</span>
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
        <h2>Where each primitive lives</h2>
        <ul>
          <li>
            <strong>The Oval Office:</strong> durable steps (1) and invoke (3). Chaos mode shows a single step retrying (1)
            and a RetryAfterError (2).
          </li>
          <li>
            <strong>The First Lady:</strong> wait for event (4). A veto is a NonRetriableError (2).
          </li>
          <li>
            <strong>Snow Day:</strong> sleep and cancel (5). <strong>Snooze:</strong> debounce (8).
          </li>
          <li>
            <strong>The cabinet:</strong> fan-out (9), one lane per household (6), priority (10), throttled speaker calls (7).
            "Got up" feeds the agent eval (12).
          </li>
          <li>
            <strong>Press briefing:</strong> batching (11).
          </li>
        </ul>
        <p className="muted small">
          The A/B test results (Primitive 12) are only visible in the Inngest Cloud dashboard, under experiments and
          scores.{" "}
          {state && (
            <>
              Demo settings: approval window {state.settings.APPROVAL_TIMEOUT}, alarm{" "}
              {state.settings.ALARM_DELAY_SECONDS === "real" ? "at 6:30 a.m." : `${state.settings.ALARM_DELAY_SECONDS}s after signing`},
              reaction window {state.settings.REACTION_TIMEOUT}.{" "}
            </>
          )}
          Your household: {hh}. No real politicians were harmed, or involved.
        </p>
      </footer>
    </main>
  );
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
