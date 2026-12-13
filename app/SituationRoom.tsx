"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRealtime } from "inngest/react";
import { CABINET, type CabinetMember } from "../lib/cabinet";
import type { HouseholdState, OrderState } from "../lib/store";
import { setMuted, sounds, unlock, canPlay } from "../lib/sound";
import { track } from "../lib/track";
import { liveToken } from "./live";
import { PRIMITIVES } from "./primitives";

type State = HouseholdState & {
  household: string;
  settings: { APPROVAL_TIMEOUT: string; ALARM_DELAY_SECONDS: string; REACTION_TIMEOUT: string; store: string };
};

type Phase = "start" | "drafting" | "sign" | "sent" | "sleep" | "wake" | "done";

const OPEN = ["queued", "running", "awaiting-signature", "sleeping", "ringing", "waking"];
const STALE_AFTER_MS = 15 * 60 * 1000;
const STEPS = ["Send the order", "First Lady decides", "Alarm sleeps", "Wake the cabinet"];
const STEP_OF: Record<Phase, number> = { start: 0, drafting: 1, sign: 1, sent: 1, sleep: 2, wake: 3, done: 4 };
const FEED_PAGE = 6;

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
  sleeping: "Signed and sleeping",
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
  const [feed, setFeed] = useState<"notes" | "press">("notes");
  const [shown, setShown] = useState(FEED_PAGE);
  const errorTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastActive = useRef(Date.now());
  const [soundOn, setSoundOn] = useState(true);
  const [soundLive, setSoundLive] = useState(false);
  const seen = useRef<Record<string, string> | null>(null);

  const [intro, setIntro] = useState(false);
  const loading = useRef(false);
  const again = useRef(false);

  const refresh = useCallback(async () => {
    if (loading.current) {
      again.current = true;
      return;
    }
    loading.current = true;
    try {
      do {
        again.current = false;
        const res = await fetch("/api/state", { cache: "no-store" });
        if (res.ok) {
          setState(await res.json());
          setReady(true);
        }
      } while (again.current);
    } finally {
      loading.current = false;
    }
  }, []);

  const [isLive, setIsLive] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (document.visibilityState === "visible") await refresh().catch(() => {});
      const idle = Date.now() - lastActive.current > 90_000;
      timer = setTimeout(tick, isLive ? 10_000 : idle ? 6000 : 1500);
    };
    tick();
    return () => clearTimeout(timer);
  }, [refresh, isLive]);

  useEffect(() => {
    setIntro(localStorage.getItem("aotu_intro") !== "seen");
  }, []);

  const closeIntro = () => {
    setIntro(false);
    localStorage.setItem("aotu_intro", "seen");
  };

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
      if (m.status === "up") (id === "dad" ? sounds.up : sounds.cheer)();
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
  if (orders.some((o) => OPEN.includes(o.status))) lastActive.current = Date.now();

  const cabinet = CABINET.map((m) => ({
    ...m,
    ...(state?.cabinet[m.id] ?? { status: "asleep", note: "" }),
  })) as (CabinetMember & { status: string; note: string; position?: number })[];
  const dadStatus = state?.cabinet.dad?.status;
  const woke = cabinet.filter((m) => m.status === "awake" || m.status === "up").length;

  const phase = phaseOf(current, decided, dadStatus, now);
  const step = STEP_OF[phase];
  const wrapping = phase === "done" && !!current && OPEN.includes(current.status);
  const approvalMs = parseDuration(state?.settings.APPROVAL_TIMEOUT ?? "2m");
  const approvalLeft = current ? Math.max(0, Math.ceil((current.updatedAt + approvalMs - now) / 1000)) : 0;
  const alarmAt = current?.alarmAt ? Date.parse(current.alarmAt) : 0;
  const secondsLeft = Math.max(0, Math.ceil((alarmAt - now) / 1000));
  const sleepShare = current && alarmAt > current.updatedAt ? Math.min(1, (alarmAt - now) / (alarmAt - current.updatedAt)) : 0;

  const meter =
    phase === "sign" ? (approvalLeft * 1000) / approvalMs : phase === "sleep" ? Math.max(0, sleepShare) : phase === "wake" ? woke / cabinet.length : 0;
  const progress = {
    start: 0,
    drafting: 0.12,
    sign: 0.25,
    sent: 0.3,
    sleep: 0.35 + 0.3 * (1 - meter),
    wake: 0.7 + 0.3 * meter,
    done: 1,
  }[phase];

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
  const lit = PRIMITIVES.filter((p) => primitive(p.n).status === "done").length;

  const decide = (action: "sign" | "veto") => {
    if (!current) return;
    setDecided(current.orderId);
    act(action, { orderId: current.orderId });
  };

  const startOrder = () => act("sign-executive-order", { chaos });
  const snooze = () => {
    setTaps((t) => t + 1);
    sounds.snooze();
    act("snooze");
  };

  const resetHousehold = async () => {
    setConfirmReset(false);
    setError("");
    setTaps(0);
    setDecided("");
    await act("new-household");
  };

  const logs = state?.log ?? [];
  const batches = groupBatches(state?.press ?? []);
  const feedTotal = feed === "notes" ? logs.length : batches.length;
  const pickFeed = (f: "notes" | "press") => {
    setFeed(f);
    setShown(FEED_PAGE);
  };

  return (
    <main>
      {state && <Live key={state.household} onTick={refresh} onLive={setIsLive} />}
      <header className="masthead">
        <div>
          <h1>The Alarm of the Union</h1>
          <p className="subtitle">One 6:30 a.m. wake-up alarm, run like a federal government through all twelve Inngest primitives.</p>
        </div>
        <div className="household" aria-live="polite">
          <span className="household-label">Your household</span>
          <strong className="household-id">{state ? `No. ${state.household}` : "Setting up…"}</strong>
          <span className="household-note">
            <span className={`live-dot${isLive ? " on" : ""}`} aria-hidden />
            {isLive ? "Live · private to this browser" : "Private to this browser"}
          </span>
          {confirmReset ? (
            <div className="household-actions">
              <button className="danger" onClick={resetHousehold} disabled={!!busy}>
                Yes, reset
              </button>
              <button className="ghost" onClick={() => setConfirmReset(false)}>
                Keep it
              </button>
            </div>
          ) : (
            <div className="household-actions">
              <button className="ghost" aria-pressed={soundOn} onClick={toggleSound}>
                {soundOn ? (soundLive ? "Sound on" : "Tap for sound") : "Sound off"}
              </button>
              <button className="ghost" onClick={() => setConfirmReset(true)} disabled={!ready || !!busy}>
                {busy === "new-household" ? "Resetting…" : "Reset"}
              </button>
            </div>
          )}
          {confirmReset && <span className="household-note">Clears your orders, cabinet and notes.</span>}
        </div>
      </header>

      {intro && (
        <section className="intro" aria-label="How it works">
          <div className="intro-head">
            <h2>How it works</h2>
            <button className="ghost dark" onClick={closeIntro}>
              Got it
            </button>
          </div>
          <ol>
            <li>
              <strong>Send the order.</strong> Press the big red button. The Oval Office drafts a wake-up order.
            </li>
            <li>
              <strong>Decide as the First Lady.</strong> Sign it or Veto it. Then the alarm sleeps, and you can Snooze or call a Snow Day.
            </li>
            <li>
              <strong>Wake the cabinet.</strong> Everyone is woken one at a time, Dad last. Press Dad got up to finish.
            </li>
          </ol>
          <p className="muted small">Each move lights up one of the twelve Inngest primitives below, with a note on what it did.</p>
        </section>
      )}

      <section className={`stage${current?.status === "ringing" ? " ringing" : ""}`} aria-label="What to do now">
        <div className="stage-info">
          <ol className="steps">
            {STEPS.map((label, i) => (
              <li key={label} className={i < step ? "past" : i === step ? "now" : ""}>
                <span className="dot">{i < step ? "✓" : i + 1}</span>
                {label}
              </li>
            ))}
          </ol>
          <div className="bar" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${progress * 100}%` }} />
          </div>
          <p className="next-text" aria-live="polite">
            {headline(phase, current, secondsLeft, woke, cabinet.length, dadStatus, now)}
          </p>
        </div>

        <div className="stage-act">
          {(phase === "start" || phase === "done") && (
            <>
              <button className="big-red go" onClick={startOrder} disabled={!ready || !!busy || wrapping}>
                {busy === "sign-executive-order" ? "Sending the order…" : wrapping ? "Wrapping up…" : phase === "done" ? "Run it again" : "Sign Executive Order 0630"}
              </button>
              <label className="chaos">
                <input type="checkbox" checked={chaos} onChange={(e) => setChaos(e.target.checked)} />
                <span>
                  <strong>Chaos mode:</strong> two services fail once, so you can watch Inngest retry them.
                </span>
              </label>
            </>
          )}

          {(phase === "drafting" || phase === "sent") && (
            <>
              <button className="big-red" disabled>
                <span className="dots">{phase === "drafting" ? "Drafting the order" : "Sending your answer"}</span>
              </button>
              <p className="sub">{phase === "drafting" ? "Sign and Veto appear here in a few seconds." : "The Oval Office is reading your answer."}</p>
            </>
          )}

          {phase === "sign" && (
            <>
              <div className="pair">
                <button className="gold go" disabled={!!busy} onClick={() => decide("sign")}>
                  Sign
                </button>
                <button className="outline" disabled={!!busy} onClick={() => decide("veto")}>
                  Veto
                </button>
              </div>
              <Meter share={meter} label={`${approvalLeft}s left to decide`} urgent={approvalLeft <= 20} />
            </>
          )}

          {phase === "sleep" && (
            <>
              <div className="pair">
                <button className="snow" onClick={() => act("snow-day")} disabled={busy === "snow-day"}>
                  Snow Day
                </button>
                <button className="snooze" onClick={snooze}>
                  Snooze
                </button>
              </div>
              <Meter share={meter} label={`Alarm in ${secondsLeft}s · Snooze taps ${taps}, counted ${state?.meta.snoozesCounted ?? 0}`} />
            </>
          )}

          {phase === "wake" && (
            <>
              <div className="pair">
                <button className={`dad${dadStatus === "awake" ? " go" : ""}`} disabled={dadStatus !== "awake" || busy === "got-up"} onClick={() => current && act("got-up", { memberId: "dad", orderId: current.orderId })}>
                  Dad got up
                </button>
                <button className="snooze" onClick={snooze}>
                  Snooze
                </button>
              </div>
              <Meter share={meter} label={`${woke} of ${cabinet.length} awake · Dad goes last`} good />
            </>
          )}
        </div>
      </section>

      <section className="grid">
        <div className="column">
          <div className="panel">
            <h2>Executive Order</h2>
            {current ? (
              <div className="order">
                <div className="order-head">
                  <span className="order-id">{current.orderId}</span>
                  <span className={`pill ${statusTone(current.status)}`}>{ORDER_LABELS[current.status] ?? current.status}</span>
                </div>
                <p className="muted">{current.note}</p>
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

          <div className="panel">
            <h2>The cabinet</h2>
            <p className="muted small">Woken one at a time, kids first and Dad last. The number is the wake order.</p>
            <ul className="cabinet">
              {cabinet.map((m) => (
                <li key={m.id} className={m.status}>
                  <span className="position">{m.position ?? "·"}</span>
                  <span className="who">
                    <strong>{m.name}</strong>
                    <span className="muted small">{m.title}</span>
                  </span>
                  <span className={`pill ${memberTone(m.status)}`}>{MEMBER_LABELS[m.status] ?? m.status}</span>
                  <button
                    className="tiny"
                    disabled={m.status !== "awake" || !current || phase !== "wake"}
                    onClick={() => current && act("got-up", { memberId: m.id, orderId: current.orderId })}
                  >
                    Got up
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="column wide">
          <div className="panel">
            <h2 className="with-count">
              The twelve primitives <span className="count">{lit} of 12 done</span>
            </h2>
            <div className="bar thin">
              <span style={{ width: `${(lit / 12) * 100}%` }} />
            </div>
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
                    <p className={s.note ? "note" : "explain"}>{s.note || p.explain}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      <section className="below">
        <div className="panel feed">
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={feed === "notes"} onClick={() => pickFeed("notes")}>
              Chief of Staff's notes
            </button>
            <button role="tab" aria-selected={feed === "press"} onClick={() => pickFeed("press")}>
              Press briefing
            </button>
          </div>

          {feed === "notes" ? (
            <ul className="log">
              {logs.length === 0 && <li className="muted">Nothing yet. Notes appear here as the order moves.</li>}
              {logs.slice(0, shown).map((l) => (
                <li key={`${l.at}${l.text}`}>
                  <time>{new Date(l.at).toLocaleTimeString("en-US")}</time>
                  <span>{l.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="batches">
              <p className="muted small">Published in batches. Each batch is one database write.</p>
              {batches.length === 0 && <p className="muted">No statements yet.</p>}
              {batches.slice(0, shown).map((b) => (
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
          )}

          {feedTotal > shown ? (
            <button className="plain wide" onClick={() => setShown((s) => s + FEED_PAGE)}>
              Show more ({feedTotal - shown} older)
            </button>
          ) : (
            shown > FEED_PAGE && (
              <button className="plain wide" onClick={() => setShown(FEED_PAGE)}>
                Show less
              </button>
            )
          )}
        </div>
      </section>

      <footer>
        <p className="muted small">
          <button className="link" onClick={() => setIntro(true)}>
            How it works
          </button>{" "}
          · Primitive 12 scores each A/B variant in Inngest Cloud, under experiments.{" "}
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

function Live({ onTick, onLive }: { onTick: () => Promise<void>; onLive: (live: boolean) => void }) {
  const { connectionStatus, messages } = useRealtime({ token: liveToken, historyLimit: 1, autoCloseOnTerminal: false, validate: false });
  const last = messages.last;
  useEffect(() => {
    onLive(connectionStatus === "open");
  }, [connectionStatus, onLive]);
  useEffect(() => {
    if (last) onTick().catch(() => {});
  }, [last, onTick]);
  return null;
}

function Meter({ share, label, urgent, good }: { share: number; label: string; urgent?: boolean; good?: boolean }) {
  return (
    <div className="sub">
      <div className={`meter${urgent ? " urgent" : ""}${good ? " good" : ""}`}>
        <span style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }} />
      </div>
      <span>{label}</span>
    </div>
  );
}

function phaseOf(current: OrderState | undefined, decided: string, dadStatus: string | undefined, now: number): Phase {
  if (!current) return "start";
  const s = current.status;
  if (OPEN.includes(s) && now - current.updatedAt > STALE_AFTER_MS) return "start";
  if (s === "queued" || s === "running") return "drafting";
  if (s === "awaiting-signature") return decided === current.orderId ? "sent" : "sign";
  if (s === "sleeping") return "sleep";
  if (["ringing", "waking", "done"].includes(s)) return dadStatus === "up" ? "done" : "wake";
  return "start";
}

function headline(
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
  if (phase === "sleep") return `Signed. The alarm rings in ${secondsLeft}s. Snow Day cancels it.`;
  if (phase === "wake")
    return dadStatus === "awake" ? "Dad is finally awake. Press Dad got up." : `The alarm is ringing. Waking the cabinet, ${woke} of ${total} awake so far.`;
  if (phase === "done") return "Dad is up. The union is awake! Run it again, or try Chaos mode.";
  if (!current) return "Press the big red button to send an Executive Order to the Oval Office.";
  if (OPEN.includes(current.status) && now - current.updatedAt > STALE_AFTER_MS) return `Order ${current.orderId} went quiet. Start a new one.`;
  return `Order ${current.orderId} ended: ${(ORDER_LABELS[current.status] ?? current.status).toLowerCase()}. Press the big red button to try again.`;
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
