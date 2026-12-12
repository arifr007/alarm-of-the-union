"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Point, Range, Report, Totals } from "../../lib/dashboard";
import { signOut } from "./actions";
import { BarList, Funnel, Heatmap, Sparkline, TimeChart, type Bar } from "./charts";

const C = { blue: "#3366c2", orange: "#e0782f", teal: "#14a085", yellow: "#d9a514", red: "#b22234" };
const RANGES: Range[] = ["1h", "24h", "7d"];
const RANGE_TEXT: Record<Range, string> = { "1h": "hour", "24h": "24 hours", "7d": "7 days" };
const TABS = [
  { id: "overview", label: "Overview" },
  { id: "orders", label: "Orders" },
  { id: "workflows", label: "Workflows" },
  { id: "services", label: "Services" },
  { id: "traffic", label: "Traffic" },
  { id: "problems", label: "Problems" },
] as const;
type Tab = (typeof TABS)[number]["id"];
const REFRESH_MS = 30_000;

type Row = Record<string, string | number | null>;

export default function Board({ timeZone, botOff }: { timeZone: string; botOff: boolean }) {
  const [range, setRange] = useState<Range>("24h");
  const [tab, setTab] = useState<Tab>("overview");
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [auto, setAuto] = useState(true);
  const [now, setNow] = useState(Date.now());
  const seq = useRef(0);

  useEffect(() => {
    const q = new URLSearchParams(location.search).get("range");
    const h = location.hash.slice(1);
    if (q && (RANGES as string[]).includes(q)) setRange(q as Range);
    if (TABS.some((t) => t.id === h)) setTab(h as Tab);
  }, []);

  useEffect(() => {
    history.replaceState(null, "", `/dashboard?range=${range}#${tab}`);
  }, [range, tab]);

  const load = useCallback(async (r: Range) => {
    const id = ++seq.current;
    setLoading(true);
    const res = await fetch(`/dashboard/data?range=${r}`, { cache: "no-store", signal: AbortSignal.timeout(20000) }).catch(() => null);
    const body = res ? await res.json().catch(() => null) : null;
    if (id !== seq.current) return;
    setLoading(false);
    if (res?.status === 401) return setExpired(true);
    if (!res?.ok || !body) return setError(body?.error ?? "The dashboard couldn't reach the server. It will try again.");
    setError("");
    setData(body);
  }, []);

  useEffect(() => {
    load(range);
  }, [range, load]);

  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => document.visibilityState === "visible" && load(range), REFRESH_MS);
    return () => clearInterval(t);
  }, [auto, range, load]);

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
          <button className="ghost" onClick={() => load(range)} disabled={loading}>
            {loading ? "Updating…" : "Refresh"}
          </button>
          <a href="/" className="ghost">
            Open the app
          </a>
          <form action={signOut}>
            <button type="submit" className="ghost">
              Sign out
            </button>
          </form>
        </div>
      </header>

      <div className="tabs" role="tablist" aria-label="Dashboard sections" onKeyDown={tabKeys}>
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

type Fmt = ReturnType<typeof makeFormat>;

function Overview({ d, fmt, go }: { d: Report; fmt: Fmt; go: (t: Tab) => void }) {
  const t = d.totals;
  const p = d.previous;
  const rate = (x: Totals) => (x.requests ? (x.requestErrors / x.requests) * 100 : 0);
  const tl = d.timeline;
  const j = d.journey;
  return (
    <>
      <Story d={d} />
      <div className="tiles">
        <Tile label="Orders" value={n(t.orders)} delta={delta(t.orders, p.orders)} spark={tl.map((x) => x.orders)} color={C.blue} />
        <Tile label="Households" value={n(t.households)} delta={delta(t.households, p.households)} spark={tl.map((x) => x.households)} color={C.teal} />
        <Tile label="API requests" value={n(t.requests)} delta={delta(t.requests, p.requests)} spark={tl.map((x) => x.requests)} color={C.blue} />
        <Tile
          label="Error rate"
          value={`${rate(t).toFixed(1)}%`}
          delta={delta(rate(t), rate(p), true, " pts")}
          spark={tl.map((x) => x.errors)}
          color={C.red}
          sub={`${n(t.requestErrors)} failed requests`}
        />
        <Tile label="Requests p95" value={ms(t.p95)} delta={delta(t.p95 ?? 0, p.p95 ?? 0, true)} spark={tl.map((x) => x.p95 ?? 0)} color={C.orange} sub={`median ${ms(t.p50)}`} />
        <Tile
          label="Function runs"
          value={n(t.runs)}
          delta={delta(t.runs, p.runs)}
          spark={tl.map((x) => x.runs)}
          color={C.teal}
          sub={`${n(t.runFailures)} failed, ${n(t.retries)} step retries`}
        />
      </div>
      <div className="grid-2">
        <Card title="Traffic" note="Requests to the app, split into successful and failed." wide>
          <TimeChart
            data={withOk(tl)}
            kind="area"
            series={[
              { key: "ok", label: "Successful", color: C.blue },
              { key: "errors", label: "Failed", color: C.red },
            ]}
            format={n}
            label={fmt.point}
            empty={`No requests in the last ${RANGE_TEXT[d.range]}.`}
          />
        </Card>
        <Card title="Order journey" note="How far each order got." action={<button className="link" onClick={() => go("orders")}>See orders</button>}>
          <Funnel
            steps={[
              { label: "Requested", value: j.requested },
              { label: "Signed", value: j.signed },
              { label: "Rang", value: j.rang },
              { label: "Dad got up", value: j.dadUp },
            ]}
          />
        </Card>
      </div>
    </>
  );
}

function withOk(tl: Point[]) {
  return tl.map((x) => ({ ...x, ok: Math.max(0, x.requests - x.errors) }));
}

function Orders({ d, fmt }: { d: Report; fmt: Fmt }) {
  const j = d.journey;
  const dec = d.decisions;
  const ended = j.vetoed + j.silent + j.snowDays;
  return (
    <>
      <div className="grid-2">
        <Card title="Order journey" note="Every order starts at the red button. Each bar shows how many made it to that step.">
          <Funnel
            steps={[
              { label: "Requested", value: j.requested },
              { label: "Drafted", value: j.drafted },
              { label: "Signed", value: j.signed },
              { label: "Rang", value: j.rang },
              { label: "Cabinet woken", value: j.cabinet },
              { label: "Dad got up", value: j.dadUp },
            ]}
          />
          <p className="footnote">
            {ended
              ? `${n(ended)} ended early: ${n(j.vetoed)} vetoed by the First Lady, ${n(j.silent)} vetoed by silence, ${n(j.snowDays)} snow days.`
              : "No order ended early in this range."}
          </p>
        </Card>
        <Card title="Outcomes over time" note="What happened to each order.">
          <TimeChart
            data={d.timeline}
            kind="bars"
            series={[
              { key: "signed", label: "Signed", color: C.blue },
              { key: "vetoed", label: "Vetoed", color: C.orange },
              { key: "snowDays", label: "Snow day", color: C.teal },
            ]}
            format={n}
            label={fmt.point}
            empty="No signed, vetoed or snow-day orders yet."
          />
        </Card>
      </div>
      <div className="grid-3">
        <Card title="How fast the First Lady decides" note="From the order being drafted to Sign or Veto.">
          <div className="stat-pair">
            <Stat label="Median" value={secs(dec.median)} />
            <Stat label="Slowest 10%" value={secs(dec.p90)} />
            <Stat label="Decisions" value={n(dec.samples)} />
          </div>
          <BarList
            color={C.blue}
            rows={dec.buckets.map((b) => ({ label: b.label, value: b.count, display: n(b.count) }))}
            empty="No decisions yet."
          />
        </Card>
        <Card title="A/B test: which message wakes Dad" note="Inngest flips a coin between two wake-up speeches.">
          <Experiment rows={d.experiment} />
        </Card>
        <Card title="Getting out of bed" note="From the alarm ringing to Dad pressing Got up.">
          <div className="stat-pair">
            <Stat label="Median wake-up" value={secs(d.wakeUp.median)} />
            <Stat label="Dad got up" value={n(j.dadUp)} />
            <Stat label="Rang" value={n(j.rang)} />
          </div>
          <p className="footnote">
            {j.rang
              ? `Dad got out of bed after ${pct(j.dadUp, j.rang)} of the alarms that rang.`
              : "No alarm has rung in this range yet."}
          </p>
        </Card>
      </div>
    </>
  );
}

function Experiment({ rows }: { rows: Report["experiment"] }) {
  if (!rows.length) return <p className="empty">No speeches written yet.</p>;
  const rated = rows.map((r) => ({ ...r, rate: r.rang ? r.dadUp / r.rang : 0 }));
  const best = rated.filter((r) => r.rang >= 1).sort((a, b) => b.rate - a.rate)[0];
  return (
    <>
      <BarList
        color={C.teal}
        max={100}
        rows={rated.map((r) => ({
          label: r.variant,
          value: r.rate * 100,
          display: r.rang ? `${Math.round(r.rate * 100)}% got up` : "not rung yet",
          note: `${n(r.orders)} written, ${n(r.rang)} rang, Dad got up ${n(r.dadUp)}`,
        }))}
      />
      <p className="footnote">
        {best && rated.every((r) => r.rang >= 3)
          ? `${best.variant} is ahead for now.`
          : "Each speech needs at least 3 alarms that rang before the comparison means much."}
      </p>
    </>
  );
}

function Workflows({ d, fmt }: { d: Report; fmt: Fmt }) {
  const maxP95 = Math.max(1, ...d.steps.map((s) => Number(s.p95 ?? 0)));
  return (
    <>
      <Card title="Runs over time" note="Finished Inngest runs, failed runs and step retries.">
        <TimeChart
          data={d.timeline}
          kind="lines"
          series={[
            { key: "runs", label: "Runs", color: C.blue },
            { key: "runFailures", label: "Failed runs", color: C.red },
            { key: "retries", label: "Step retries", color: C.orange },
          ]}
          format={n}
          label={fmt.point}
          empty="No function runs in this range."
        />
      </Card>
      <div className="grid-2">
        <Card title="Functions" note="Failed runs include vetoes, which stop on purpose.">
          <DataTable
            head={["Function", "Done", "Failed", "Retries", "p50", "p95"]}
            rows={d.functions.map((r) => [r.name, n(r.completed), n(r.failed), n(r.retries), ms(r.p50), ms(r.p95)])}
          />
        </Card>
        <Card title="Slowest steps" note="Sorted by p95. The bar shows p95 against the slowest step.">
          <BarList
            color={C.orange}
            rows={d.steps.slice(0, 10).map((s) => ({
              label: String(s.name),
              value: Number(s.p95 ?? 0),
              display: ms(s.p95),
              note: `${n(s.ok)} ok · ${n(s.retries)} retries · ${n(s.failed)} failed · median ${ms(s.p50)}`,
              tone: Number(s.p95 ?? 0) === maxP95 ? "warn" : undefined,
            }))}
            empty="No steps ran in this range."
          />
        </Card>
      </div>
    </>
  );
}

function Services({ d }: { d: Report }) {
  const rows = d.services;
  const latency: Bar[] = rows.map((s) => ({ label: String(s.name), value: Number(s.p95 ?? 0), display: ms(s.p95), note: `median ${ms(s.p50)} · slowest ${ms(s.max)}` }));
  const errors: Bar[] = rows.map((s) => {
    const rate = Number(s.calls) ? (Number(s.errors) / Number(s.calls)) * 100 : 0;
    return { label: String(s.name), value: rate, display: `${rate.toFixed(0)}%`, note: `${n(s.errors)} of ${n(s.calls)} calls failed`, tone: rate >= 20 ? "bad" : rate > 0 ? "warn" : undefined };
  });
  return (
    <>
      <div className="grid-2">
        <Card title="How slow each service is" note="p95: 95% of calls finish faster than this.">
          <BarList color={C.blue} rows={latency} empty="No service calls in this range." />
        </Card>
        <Card title="How often each service fails" note="Chaos mode makes weather and the speaker fail once on purpose. Inngest retries them.">
          <BarList color={C.red} rows={errors} empty="No service calls in this range." />
        </Card>
      </div>
      <Card title="All services">
        <DataTable
          head={["Service", "Calls", "Errors", "p50", "p95", "Slowest"]}
          rows={rows.map((r) => [r.name, n(r.calls), n(r.errors), ms(r.p50), ms(r.p95), ms(r.max)])}
        />
      </Card>
    </>
  );
}

function Traffic({ d, fmt, botOff }: { d: Report; fmt: Fmt; botOff: boolean }) {
  const total = d.botChecks.reduce((s, b) => s + b.count, 0);
  return (
    <>
      <div className="grid-2">
        <Card title="Response time" note="Median and p95 for requests to the app.">
          <TimeChart
            data={d.timeline}
            kind="lines"
            series={[
              { key: "p50", label: "Median", color: C.blue },
              { key: "p95", label: "p95", color: C.orange },
            ]}
            format={(v) => ms(v)}
            label={fmt.point}
            empty="No requests in this range."
          />
        </Card>
        <Card title="Active households" note="Households that sent at least one request.">
          <TimeChart
            data={d.timeline}
            kind="bars"
            series={[{ key: "households", label: "Households", color: C.teal }]}
            format={n}
            label={fmt.point}
            empty="No households in this range."
          />
        </Card>
      </div>
      <div className="grid-2">
        <Card title="Requests by button" note="Which buttons people press, and how fast the app answers.">
          <BarList
            color={C.blue}
            rows={d.actions.map((a) => ({
              label: label(String(a.name)),
              value: Number(a.calls),
              display: n(a.calls),
              note: `${n(a.errors)} failed · median ${ms(a.p50)} · p95 ${ms(a.p95)}`,
              tone: Number(a.errors) ? "warn" : undefined,
            }))}
          />
        </Card>
        <Card title="Busiest hours" note={`Requests by day and hour over the last 7 days, ${fmt.zone} time.`}>
          <Heatmap cells={d.heatmap} />
        </Card>
      </div>
      <Card title="Bot check" note={botOff ? "BotID is paused, so requests are not checked right now." : "Vercel BotID checks every button press."}>
        <BarList
          color={C.yellow}
          rows={d.botChecks.map((b) => ({ label: label(b.check), value: b.count, display: `${n(b.count)} (${pct(b.count, total)})` }))}
          empty="No requests in this range."
        />
        <p className="footnote">{n(d.totals.botBlocks)} requests were blocked as bots in this range.</p>
      </Card>
    </>
  );
}

const KINDS = ["all", "request", "run", "step", "service"] as const;

function Problems({ d, fmt }: { d: Report; fmt: Fmt }) {
  const [kind, setKind] = useState<(typeof KINDS)[number]>("all");
  const [q, setQ] = useState("");
  const list = d.failures.filter(
    (f) => (kind === "all" || f.kind === kind) && (!q || `${f.name} ${f.message ?? ""} ${f.order_id ?? ""} ${f.status}`.toLowerCase().includes(q.toLowerCase())),
  );
  const count = (k: string) => d.failures.filter((f) => k === "all" || f.kind === k).length;
  return (
    <>
      <Card title="Problems over time" note="Failed requests, failed runs and step retries.">
        <TimeChart
          data={d.timeline}
          kind="bars"
          series={[
            { key: "errors", label: "Failed requests", color: C.red },
            { key: "runFailures", label: "Failed runs", color: C.orange },
            { key: "retries", label: "Step retries", color: C.yellow },
          ]}
          format={n}
          label={fmt.point}
          empty={`Nothing went wrong in the last ${RANGE_TEXT[d.range]}.`}
        />
      </Card>
      <Card title="Problem log" note="The latest 100 problems, newest first. Vetoes and chaos-mode errors are expected.">
        <div className="filters">
          <div className="chips" role="group" aria-label="Kind">
            {KINDS.map((k) => (
              <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
                {k === "all" ? "All" : `${label(k)}s`} <span>{count(k)}</span>
              </button>
            ))}
          </div>
          <input type="search" placeholder="Search name, order or message" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search problems" />
        </div>
        {list.length === 0 ? (
          <p className="empty">{d.failures.length ? "Nothing matches this filter." : "Nothing failed in this range."}</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Kind</th>
                  <th>Name</th>
                  <th>Status</th>
                  <th>Order</th>
                  <th>Message</th>
                </tr>
              </thead>
              <tbody>
                {list.map((f: Row, i) => (
                  <tr key={i}>
                    <td className="nowrap" title={fmt.full(String(f.at))}>
                      {fmt.clock(String(f.at))}
                    </td>
                    <td>{label(String(f.kind))}</td>
                    <td className="mono">{f.name}</td>
                    <td>
                      <span className={`status ${tone(String(f.status))}`}>{f.status}</span>
                    </td>
                    <td className="mono">{f.order_id ?? ""}</td>
                    <td>{f.message ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

function Story({ d }: { d: Report }) {
  const items = storyOf(d);
  return (
    <section className="story" aria-label="Summary">
      <p className="story-lead">{items[0].text}</p>
      <ul>
        {items.slice(1).map((s, i) => (
          <li key={i} className={s.tone}>
            {s.text}
          </li>
        ))}
      </ul>
    </section>
  );
}

function storyOf(d: Report) {
  const t = d.totals;
  const j = d.journey;
  const span = RANGE_TEXT[d.range];
  const out: { tone: "good" | "warn" | "bad" | "info"; text: string }[] = [];
  if (!t.requests) {
    out.push({ tone: "info", text: `Quiet so far. Nobody used the app in the last ${span}.` });
  } else {
    const change = d.previous.orders ? Math.round(((t.orders - d.previous.orders) / d.previous.orders) * 100) : null;
    const trend = change === null ? (t.orders ? `, up from none in the ${span} before` : "") : change === 0 ? ", the same as the period before" : `, ${Math.abs(change)}% ${change > 0 ? "more" : "fewer"} than the ${span} before`;
    out.push({ tone: "info", text: `In the last ${span}, ${plural(t.households, "household")} sent ${plural(t.orders, "order")}${trend}.` });
  }
  if (j.drafted) {
    out.push({ tone: "info", text: `${n(j.signed)} of ${plural(j.drafted, "drafted order")} got signed, ${n(j.rang)} rang, and Dad got out of bed for ${n(j.dadUp)}.` });
  }
  if (d.decisions.samples) out.push({ tone: "info", text: `The First Lady decides in a median of ${secs(d.decisions.median)}.` });
  const shaky = d.services
    .map((s) => ({ name: String(s.name), calls: Number(s.calls), errors: Number(s.errors) }))
    .filter((s) => s.errors)
    .sort((a, b) => b.errors / b.calls - a.errors / a.calls)[0];
  if (shaky) out.push({ tone: "warn", text: `${label(shaky.name)} was the shakiest service: ${n(shaky.errors)} of ${n(shaky.calls)} calls failed, and Inngest retried steps ${plural(t.retries, "time")}.` });
  if (t.serverErrors) out.push({ tone: "bad", text: `${plural(t.serverErrors, "request")} hit a server error. See Problems.` });
  else if (t.requests) out.push({ tone: "good", text: "No server errors in this range." });
  const busiest = [...d.heatmap].sort((a, b) => b.count - a.count)[0];
  if (busiest && d.range === "7d") out.push({ tone: "info", text: `The busiest hour this week was ${DAY[busiest.day - 1]} at ${busiest.hour}:00.` });
  return out;
}

const DAY = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function Tile({ label, value, delta, spark, color, sub }: { label: string; value: string; delta: Delta; spark: number[]; color: string; sub?: string }) {
  return (
    <div className="tile">
      <span className="tile-label">{label}</span>
      <span className="tile-value">{value}</span>
      <span className={`tile-delta ${delta.tone}`}>{delta.text}</span>
      <Sparkline values={spark} color={color} />
      {sub && <span className="tile-sub">{sub}</span>}
    </div>
  );
}

function Card({ title, note, children, action, wide }: { title: string; note?: string; children: ReactNode; action?: ReactNode; wide?: boolean }) {
  return (
    <section className={`box${wide ? " wide" : ""}`}>
      <div className="box-head">
        <div>
          <h2>{title}</h2>
          {note && <p className="box-note">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function DataTable({ head, rows }: { head: string[]; rows: unknown[][] }) {
  if (!rows.length) return <p className="empty">No data in this range.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} className={i ? "num" : undefined}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} className={j ? "num" : "mono"}>
                  {String(cell ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Delta = { text: string; tone: "up" | "down" | "flat" | "bad" | "good" };

function delta(cur: number, prev: number, lowerIsBetter = false, unit = "%"): Delta {
  if (!prev && !cur) return { text: "No change", tone: "flat" };
  if (!prev) return { text: "Up from 0", tone: lowerIsBetter ? "bad" : "up" };
  const change = unit === "%" ? Math.round(((cur - prev) / prev) * 100) : Math.round((cur - prev) * 10) / 10;
  if (!change) return { text: "No change", tone: "flat" };
  const better = lowerIsBetter ? change < 0 : change > 0;
  const tone = lowerIsBetter ? (better ? "good" : "bad") : better ? "up" : "down";
  return { text: `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}${unit} vs before`, tone };
}

function makeFormat(timeZone: string, range: Range) {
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

function n(value: unknown) {
  return new Intl.NumberFormat("en-US", { notation: Number(value) >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(Number(value ?? 0));
}

function ms(value: unknown) {
  if (value === null || value === undefined) return "–";
  const v = Number(value);
  return v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`;
}

function secs(value: number | null) {
  if (value === null) return "–";
  return value >= 90 ? `${Math.round(value / 60)} min` : `${value} s`;
}

function pct(part: number, whole: number) {
  return whole ? `${Math.round((part / whole) * 100)}%` : "–";
}

function plural(count: number, word: string) {
  return `${n(count)} ${word}${count === 1 ? "" : "s"}`;
}

function label(value: string) {
  const s = value.replace(/[-_/]/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function tone(status: string) {
  if (status === "retrying" || status === "429") return "warn";
  return "bad";
}

function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  return s < 10 ? "just now" : s < 60 ? `${s} s ago` : `${Math.round(s / 60)} min ago`;
}
