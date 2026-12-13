"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CABINET, type CabinetMember } from "../lib/cabinet";
import type { HouseholdState, OrderState } from "../lib/store";
import { setMuted, sounds, unlock, canPlay } from "../lib/sound";
import { track } from "../lib/track";
import { PRIMITIVES } from "./primitives";

type State = HouseholdState & {
  household: string;
  settings: { APPROVAL_TIMEOUT: string; ALARM_DELAY_SECONDS: string; REACTION_TIMEOUT: string; store: string };
};

const OPEN = ["queued", "running", "awaiting-signature", "sleeping", "ringing", "waking"];
const STALE_AFTER_MS = 15 * 60 * 1000;
const STEPS = ["Press the red button", "Sign as the First Lady", "Wait for the alarm", "Press Dad got up"];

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
  ringing: "Ringing",
  waking: "Waking the cabinet",
  done: "Done",
  vetoed: "Vetoed",
  "vetoed-by-silence": "Vetoed by silence",
  cancelled: "Snow day",
  failed: "Failed",
};

export default function SituationRoom() {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<State | null>(null);
  const [chaos, setChaos] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [taps, setTaps] = useState(0);
  const [decided, setDecided] = useState("");
  const [busy, setBusy] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const errorTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastActive = useRef(Date.now());
  const [soundOn, setSoundOn] = useState(true);
  const [soundLive, setSoundLive] = useState(false);
  const seen = useRef<Record<string, string> | null>(null);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/state", { cache: "no-store" });
    if (!res.ok) return;
    setState(await res.json());
    setReady(true);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (document.visibilityState === "visible") await refresh().catch(() => {});
      const idle = Date.now() - lastActive.current > 90_000;
      timer = setTimeout(tick, idle ? 6000 : 1500);
    };
    tick();
    return () => clearTimeout(timer);
  }, [refresh]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const on = localStorage.getItem("aotu_sound") !== "off";
    setSoundOn(on);
    setMuted(!on);
    const wake = () => {
      unlock();
      setTimeout(() => setSoundLive(canPlay()), 50);
    };
    document.addEventListener("pointerdown", wake);
    document.addEventListener("keydown", wake);
    return () => {
      document.removeEventListener("pointerdown", wake);
      document.removeEventListener("keydown", wake);
    };
  }, []);

  useEffect(() => {
    if (!state) return;
    const next: Record<string, string> = {};
    for (const o of state.orders) next[o.orderId] = o.status;
    for (const [id, m] of Object.entries(state.cabinet)) next[`member:${id}`] = m.status;
    const before = seen.current;
    seen.current = next;
    if (!before) return;
    for (const o of state.orders) {
      const was = before[o.orderId];
      if (!was || was === o.status) continue;
      if (was === "sleeping" && ["ringing", "waking", "done"].includes(o.status)) {
        if (o.variant === "drill-sergeant") sounds.drillAlarm();
        else sounds.gentleAlarm();
      }
      if (o.status === "vetoed" || o.status === "vetoed-by-silence") sounds.veto();
      if (o.status === "cancelled") sounds.snow();
    }
    for (const [id, m] of Object.entries(state.cabinet)) {
      const was = before[`member:${id}`];
      if (!was || was === m.status) continue;
      if (["asleep", "queued"].includes(was) && ["waking", "speaker-queued", "awake"].includes(m.status)) sounds.knock();
      if (m.status === "up") sounds.up();
    }
  }, [state]);

  const toggleSound = () => {
    const on = soundOn && !soundLive ? true : !soundOn;
    setSoundOn(on);
    setMuted(!on);
    localStorage.setItem("aotu_sound", on ? "on" : "off");
    setTimeout(() => {
      setSoundLive(canPlay());
      if (on) sounds.sign();
    }, 50);
  };

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    lastActive.current = Date.now();
    setError("");
    if (action !== "snooze") setBusy(action);
    track(action, { chaos: Boolean(extra.chaos) });
    const res = await fetch("/api/action", {
      signal: AbortSignal.timeout(15000),
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    }).catch(() => null);
    if (res?.ok) {
      if (action === "sign-executive-order") sounds.start();
      if (action === "sign") sounds.sign();
    }
    const body = res ? await res.json().catch(() => ({})) : {};
    setBusy("");
    if (!res?.ok) {
      setError(body.error ?? "The West Wing didn't answer. Check your connection and try again.");
      clearTimeout(errorTimer.current);
      errorTimer.current = setTimeout(() => setError(""), 8000);
    }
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

  const cabinet = CABINET.map((m) => ({
    ...m,
    ...(state?.cabinet[m.id] ?? { status: "asleep", note: "" }),
  })) as (CabinetMember & { status: string; note: string; position?: number })[];

  const pressBatches = groupBatches(state?.press ?? []);
  const approvalMs = parseDuration(state?.settings.APPROVAL_TIMEOUT ?? "2m");
  const approvalLeft =
    current?.status === "awaiting-signature" ? Math.max(0, Math.ceil((current.updatedAt + approvalMs - now) / 1000)) : null;
  const secondsLeft = current?.alarmAt ? Math.max(0, Math.ceil((Date.parse(current.alarmAt) - now) / 1000)) : null;
  const awaiting = current?.status === "awaiting-signature" && decided !== current.orderId;
  const dadStatus = state?.cabinet.dad?.status;
  const lit = PRIMITIVES.filter((p) => primitive(p.n).status === "done").length;
  const move = nextMove(current, awaiting, approvalLeft, secondsLeft, dadStatus);

  const sleeping = current?.status === "sleeping";
  const dadAwake = dadStatus === "awake" && !!current;

  const decide = (action: "sign" | "veto") => {
    if (!current) return;
    setDecided(current.orderId);
    act(action, { orderId: current.orderId });
  };

  const resetHousehold = async () => {
    setConfirmReset(false);
    setError("");
    setTaps(0);
    setDecided("");
    await act("new-household");
  };

  return (
    <main>
      <header className="masthead">
        <div>
          <h1>The Alarm of the Union</h1>
          <p className="subtitle">One 6:30 a.m. wake-up alarm, run like a federal government through all twelve Inngest primitives.</p>
        </div>
        <div className="household" aria-live="polite">
          <span className="household-label">Your household</span>
          <strong className="household-id">{state ? `No. ${state.household}` : "Setting up…"}</strong>
          <span className="household-note">Private to this browser</span>
          <button className="sound" aria-pressed={soundOn} onClick={toggleSound}>
            {soundOn ? (soundLive ? "Sound on" : "Tap for sound") : "Sound off"}
          </button>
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
        <p className="next-text">{move.text}</p>
      </section>

      <section className="grid">
        <div className="column">
          <div className="panel desk">
            <h2>Your controls</h2>

            <div className="control">
              <span className="control-label">Start an order</span>
              <button
                className={`big-red${move.step === 0 && !blocking ? " go" : ""}`}
                onClick={() => act("sign-executive-order", { chaos })}
                disabled={!ready || !!blocking || !!busy}
              >
                {busy === "sign-executive-order" ? "Sending the order…" : "Sign Executive Order 0630"}
              </button>
              <p className="hint">
                {!blocking
                  ? "Sends a new order to the Oval Office."
                  : blocking.status === "waking"
                    ? `Order ${blocking.orderId} ends when Dad gets up.`
                    : `Order ${blocking.orderId} is open. Finish it or press Snow Day first.`}
              </p>
              <label className="chaos">
                <input type="checkbox" checked={chaos} onChange={(e) => setChaos(e.target.checked)} />
                <span>
                  <strong>Chaos mode:</strong> two services fail once, so you can watch Inngest retry them.
                </span>
              </label>
            </div>

            <div className="control">
              <span className="control-label">Decide as the First Lady</span>
              <div className="pair">
                <button className={`gold${awaiting ? " go" : ""}`} disabled={!awaiting || !!busy} onClick={() => decide("sign")}>
                  Sign
                </button>
                <button className="outline" disabled={!awaiting || !!busy} onClick={() => decide("veto")}>
                  Veto
                </button>
              </div>
              <p className="hint">
                {awaiting
                  ? `${approvalLeft ?? 0}s left. Silence counts as a veto.`
                  : `Opens when an order is drafted. You get ${state?.settings.APPROVAL_TIMEOUT ?? "2m"}.`}
              </p>
            </div>

            <div className="control">
              <span className="control-label">While the alarm sleeps</span>
              <div className="pair">
                <button className={`snow${sleeping ? " go" : ""}`} onClick={() => act("snow-day")} disabled={!ready || busy === "snow-day"}>
                  Snow Day
                </button>
                <button
                  className="snooze"
                  disabled={!ready}
                  onClick={() => {
                    setTaps((t) => t + 1);
                    sounds.snooze();
                    act("snooze");
                  }}
                >
                  Snooze
                </button>
              </div>
              <p className="hint">
                Snow Day cancels the alarm. Snooze taps: {taps}, counted: {state?.meta.snoozesCounted ?? 0}.
              </p>
            </div>

            <div className="control">
              <span className="control-label">Get Dad up</span>
              <button
                className={`dad${dadAwake ? " go" : ""}`}
                disabled={!dadAwake || busy === "got-up"}
                onClick={() => current && act("got-up", { memberId: "dad", orderId: current.orderId })}
              >
                Dad got up
              </button>
            </div>

            <div className="control">
              <span className="control-label">Start over</span>
              {confirmReset ? (
                <div className="pair">
                  <button className="danger" onClick={resetHousehold} disabled={!!busy}>
                    Yes, reset
                  </button>
                  <button className="plain" onClick={() => setConfirmReset(false)}>
                    Keep it
                  </button>
                </div>
              ) : (
                <button className="plain wide" onClick={() => setConfirmReset(true)} disabled={!ready || !!busy}>
                  {busy === "new-household" ? "Resetting…" : "Reset my household"}
                </button>
              )}
              <p className="hint">
                {confirmReset
                  ? "This clears your orders, cabinet and notes. You can't undo it."
                  : "Clears everything and gives you a new, empty household."}
              </p>
            </div>
          </div>

          <div className="panel">
            <h2>Executive Order</h2>
            {current ? (
              <div className="order">
                <div className="order-head">
                  <span className="order-id">{current.orderId}</span>
                  <span className={`pill ${statusTone(current.status)}`}>{ORDER_LABELS[current.status] ?? current.status}</span>
                </div>
                <p className="muted">{current.note}</p>
                {sleeping && secondsLeft !== null && (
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
                        {p.n}. {p.name}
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
        <div className="panel">
          <h2>The cabinet</h2>
          <p className="muted small">Woken one at a time, kids first and Dad last. The number is the wake order.</p>
          <ul className="cabinet">
            {cabinet.map((m) => (
              <li key={m.id}>
                <span className="position">{m.position ?? "·"}</span>
                <span className="who">
                  <strong>{m.name}</strong>
                  <span className="muted small">{m.title}</span>
                </span>
                <span className={`pill ${memberTone(m.status)}`}>{MEMBER_LABELS[m.status] ?? m.status}</span>
                <button
                  className="tiny"
                  disabled={m.status !== "awake" || !current}
                  onClick={() => current && act("got-up", { memberId: m.id, orderId: current.orderId })}
                >
                  Got up
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="panel">
          <h2>Press briefing</h2>
          <p className="muted small">Published in batches. Each batch is one database write.</p>
          <div className="scroll">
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
        </div>

        <div className="panel">
          <h2>Chief of Staff's notes</h2>
          <ul className="log scroll">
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
          Primitive 12 scores each A/B variant in Inngest Cloud, under experiments.{" "}
          {state && (
            <>
              Demo settings: approval window {state.settings.APPROVAL_TIMEOUT}, alarm{" "}
              {state.settings.ALARM_DELAY_SECONDS === "real" ? "at 6:30 a.m." : `${state.settings.ALARM_DELAY_SECONDS}s after signing`}.{" "}
            </>
          )}
        </p>
      </footer>

      {error && (
        <div className="toast" role="alert">
          <span>{error}</span>
          <button className="toast-close" aria-label="Dismiss" onClick={() => setError("")}>
            ×
          </button>
        </div>
      )}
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
    return { step: 1, text: "The order is being drafted. Sign lights up in a few seconds." };
  if (status === "awaiting-signature")
    return awaiting
      ? { step: 1, text: `Sign or Veto as the First Lady. ${approvalLeft ?? 0}s left before silence counts as a veto.` }
      : { step: 1, text: "Your answer is on its way to the Oval Office." };
  if (status === "sleeping")
    return { step: 2, text: `The alarm rings in ${secondsLeft ?? 0}s. Press Snow Day to cancel it, or mash Snooze.` };
  if (status === "ringing" || status === "waking" || status === "done") {
    if (dadStatus === "up") return { step: 4, text: "All done. Run it again, or turn on Chaos mode to watch the retries." };
    if (dadStatus === "awake") return { step: 3, text: "Dad is awake. Press Dad got up." };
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
