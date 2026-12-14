"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CABINET } from "@/lib/cabinet";
import { isOpen } from "@/lib/orders";
import { canPlay, setMuted, sounds, unlock } from "@/lib/sound";
import type { OrderState } from "@/lib/store";
import { track } from "@/lib/track";
import CabinetPanel, { type Seat } from "./CabinetPanel";
import Feed from "./Feed";
import Intro from "./Intro";
import { STEPS, STEP_OF } from "./labels";
import Live from "./Live";
import Masthead from "./Masthead";
import Meter from "./Meter";
import OrderPanel from "./OrderPanel";
import { type State, headline, parseDuration, phaseOf } from "./phase";
import PrimitivesPanel from "./PrimitivesPanel";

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
  if (orders.some(isOpen)) lastActive.current = Date.now();

  const cabinet = CABINET.map((m) => ({
    ...m,
    ...(state?.cabinet[m.id] ?? { status: "asleep", note: "" }),
  })) as Seat[];
  const dadStatus = state?.cabinet.dad?.status;
  const woke = cabinet.filter((m) => m.status === "awake" || m.status === "up").length;

  const phase = phaseOf(current, decided, dadStatus, now);
  const step = STEP_OF[phase];
  const wrapping = phase === "done" && !!current && isOpen(current);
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
    const saved = state?.primitives[String(n)];
    if (!saved && n === 8 && phase === "done") return { status: "skipped", note: "Skipped this run. Mash Snooze while the alarm sleeps to light it up." };
    return saved ?? { status: "pending", note: "" };
  };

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

  return (
    <main>
      {state && <Live key={state.household} onTick={refresh} onLive={setIsLive} />}
      <Masthead
        household={state?.household}
        isLive={isLive}
        ready={ready}
        busy={busy}
        soundOn={soundOn}
        soundLive={soundLive}
        confirmReset={confirmReset}
        setConfirmReset={setConfirmReset}
        resetHousehold={resetHousehold}
        toggleSound={toggleSound}
      />

      {intro && <Intro onClose={closeIntro} />}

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
          <OrderPanel current={current} />
          <CabinetPanel cabinet={cabinet} canConfirm={!!current && phase === "wake"} onGotUp={(memberId) => current && act("got-up", { memberId, orderId: current.orderId })} />
        </div>

        <div className="column wide">
          <PrimitivesPanel primitive={primitive} />
        </div>
      </section>

      <section className="below">
        <Feed log={state?.log ?? []} press={state?.press ?? []} />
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
