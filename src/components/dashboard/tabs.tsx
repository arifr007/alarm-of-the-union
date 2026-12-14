import { useState } from "react";
import type { Report, Totals } from "@/lib/dashboard";
import { BarList, Funnel, Heatmap, TimeChart, type Bar } from "./charts";
import { C, RANGE_TEXT, type Row, type Tab } from "./constants";
import { type Fmt, delta, label, ms, n, pct, plural, secs, tone, withOk } from "./format";
import { Card, DataTable, Stat, Tile } from "./ui";

export function Overview({ d, fmt, go }: { d: Report; fmt: Fmt; go: (t: Tab) => void }) {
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


export function Orders({ d, fmt }: { d: Report; fmt: Fmt }) {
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

export function Workflows({ d, fmt }: { d: Report; fmt: Fmt }) {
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

export function Services({ d }: { d: Report }) {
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

export function Traffic({ d, fmt, botOff }: { d: Report; fmt: Fmt; botOff: boolean }) {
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

export function Problems({ d, fmt }: { d: Report; fmt: Fmt }) {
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
          <input type="search" placeholder="Search problems" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search problems" />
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

