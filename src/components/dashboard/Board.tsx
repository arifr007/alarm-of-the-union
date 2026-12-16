"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Range, Report, Source } from "@/lib/dashboard";
import { signOut } from "@/app/dashboard/actions";
import { REFRESH_MS, RANGES, TABS, type Tab } from "./constants";
import { ago, makeFormat } from "./format";
import { Orders, Overview, Problems, Services, Traffic, Workflows } from "./tabs";

type Automation = { enabled: boolean; lockedOff: boolean; today: number; cap: number };

const SOURCE_LABELS: [Source, string][] = [
  ["all", "Everyone"],
  ["people", "People"],
  ["automation", "Automation"],
];

export default function Board({ timeZone, botOff }: { timeZone: string; botOff: boolean }) {
  const [range, setRange] = useState<Range>("24h");
  const [source, setSource] = useState<Source>("all");
  const [tab, setTab] = useState<Tab>("overview");
  const [data, setData] = useState<Report | null>(null);
  const [automation, setAutomation] = useState<Automation | null>(null);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [auto, setAuto] = useState(true);
  const [now, setNow] = useState(Date.now());
  const seq = useRef(0);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const q = params.get("range");
    const s = params.get("source");
    const h = location.hash.slice(1);
    if (q && (RANGES as string[]).includes(q)) setRange(q as Range);
    if (SOURCE_LABELS.some(([id]) => id === s)) setSource(s as Source);
    if (TABS.some((t) => t.id === h)) setTab(h as Tab);
  }, []);

  useEffect(() => {
    history.replaceState(null, "", `/dashboard?range=${range}&source=${source}#${tab}`);
  }, [range, source, tab]);

  const load = useCallback(async (r: Range, s: Source) => {
    const id = ++seq.current;
    setLoading(true);
    const res = await fetch(`/dashboard/data?range=${r}&source=${s}`, { cache: "no-store", signal: AbortSignal.timeout(20000) }).catch(() => null);
    const body = res ? await res.json().catch(() => null) : null;
    if (id !== seq.current) return;
    setLoading(false);
    if (res?.status === 401) return setExpired(true);
    if (!res?.ok || !body) return setError(body?.error ?? "The dashboard couldn't reach the server. It will try again.");
    setError("");
    setData(body);
    setAutomation(body.automation ?? null);
  }, []);

  useEffect(() => {
    load(range, source);
  }, [range, source, load]);

  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => document.visibilityState === "visible" && load(range, source), REFRESH_MS);
    return () => clearInterval(t);
  }, [auto, range, source, load]);

  const switchAutomation = async (enabled: boolean) => {
    setSwitching(true);
    const res = await fetch("/dashboard/data", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ automation: enabled }),
    }).catch(() => null);
    const body = res ? await res.json().catch(() => null) : null;
    setSwitching(false);
    if (res?.status === 401) return setExpired(true);
    if (!res?.ok || !body) return setError(body?.error ?? "The switch didn't save. Try again.");
    setAutomation(body);
  };

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  const fmt = useMemo(() => makeFormat(timeZone, range), [timeZone, range]);

  const tabKeys = (e: KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
    if (next === null) return;
    const t = TABS[(next + TABS.length) % TABS.length];
    setTab(t.id);
    document.getElementById(`tab-${t.id}`)?.focus();
  };

  if (expired) {
    return (
      <main className="dash narrow">
        <div className="signin">
          <h1>Dashboard</h1>
          <p>Your session ended. Sign in again to keep watching.</p>
          <a className="primary-link" href="/dashboard">
            Sign in again
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="dash">
      <header className="dash-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">
            The Alarm of the Union, live from the metrics table. Times in {timeZone}.
            {data && <> Updated {ago(data.generatedAt, now)}.</>}
          </p>
        </div>
        <div className="dash-actions">
          <div className="segmented" role="group" aria-label="Time range">
            {RANGES.map((r) => (
              <button key={r} aria-pressed={r === range} onClick={() => setRange(r)}>
                Last {r}
              </button>
            ))}
          </div>
          <label className="toggle">
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
            Auto-refresh
          </label>
          <button className="dash-btn" onClick={() => load(range, source)} disabled={loading}>
            {loading ? "Updating…" : "Refresh"}
          </button>
          <a href="/" className="dash-btn">
            Open the app
          </a>
          <form action={signOut}>
            <button type="submit" className="dash-btn">
              Sign out
            </button>
          </form>
        </div>
      </header>

      <div className="dash-actions" style={{ marginBottom: 12 }}>
        <div className="segmented" role="group" aria-label="Whose traffic">
          {SOURCE_LABELS.map(([id, label]) => (
            <button key={id} aria-pressed={id === source} onClick={() => setSource(id)}>
              {label}
            </button>
          ))}
        </div>
        {automation && (
          <p className="muted dash-actions" style={{ margin: 0 }}>
            Automation{" "}
            {automation.lockedOff
              ? "is off in the project settings."
              : automation.enabled
                ? `is on: ${Math.min(automation.today, automation.cap)} of ${automation.cap} simulated households today.`
                : "is paused."}
            {!automation.lockedOff && (
              <button className="dash-btn" onClick={() => switchAutomation(!automation.enabled)} disabled={switching}>
                {switching ? "Saving…" : automation.enabled ? "Pause automation" : "Resume automation"}
              </button>
            )}
          </p>
        )}
      </div>

      <div className="dash-tabs" role="tablist" aria-label="Dashboard sections" onKeyDown={tabKeys}>
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            {t.id === "problems" && data && data.failures.length > 0 && <span className="tab-count">{data.failures.length}</span>}
          </button>
        ))}
      </div>

      {error && (
        <p className="banner" role="alert">
          {error}
        </p>
      )}

      <section id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className={loading && data ? "panel-body dim" : "panel-body"}>
        {!data ? (
          <div className="skeleton" aria-busy="true">
            <span />
            <span />
            <span />
          </div>
        ) : tab === "overview" ? (
          <Overview d={data} fmt={fmt} go={setTab} />
        ) : tab === "orders" ? (
          <Orders d={data} fmt={fmt} />
        ) : tab === "workflows" ? (
          <Workflows d={data} fmt={fmt} />
        ) : tab === "services" ? (
          <Services d={data} />
        ) : tab === "traffic" ? (
          <Traffic d={data} fmt={fmt} botOff={botOff} />
        ) : (
          <Problems d={data} fmt={fmt} />
        )}
      </section>
    </main>
  );
}
