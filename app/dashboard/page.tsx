import type { Metadata } from "next";
import { cookies } from "next/headers";
import { SESSION_COOKIE, adminEnabled, validSession } from "../../lib/admin";
import { RANGES, report, type Range, type Report } from "../../lib/dashboard";
import { signOut } from "./actions";
import SignIn from "./SignIn";
import "./dashboard.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Power dashboard · The Alarm of the Union", robots: { index: false, follow: false } };

const TIME_ZONE = process.env.DASHBOARD_TIME_ZONE || "Asia/Jakarta";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  if (!adminEnabled()) {
    return (
      <main className="dash narrow">
        <div className="signin">
          <h1>Power dashboard</h1>
          <p>The dashboard is off. Add an ADMIN_PASSWORD of at least 12 characters in the Vercel project settings, then redeploy.</p>
          <a href="/" className="back">
            Back to the alarm
          </a>
        </div>
      </main>
    );
  }

  if (!validSession((await cookies()).get(SESSION_COOKIE)?.value)) {
    return (
      <main className="dash narrow">
        <SignIn />
      </main>
    );
  }

  const asked = (await searchParams).range;
  const range: Range = asked && asked in RANGES ? (asked as Range) : "24h";
  const data = await report(range);

  return (
    <main className="dash">
      <header className="dash-head">
        <div>
          <h1>Power dashboard</h1>
          <p className="muted">Live from the Neon metrics table. Times in {TIME_ZONE}.</p>
        </div>
        <nav className="dash-actions" aria-label="Dashboard">
          <div className="segmented" role="group" aria-label="Time range">
            {(Object.keys(RANGES) as Range[]).map((r) => (
              <a key={r} href={`/dashboard?range=${r}`} aria-current={r === range ? "page" : undefined}>
                Last {r}
              </a>
            ))}
          </div>
          <a href={`/dashboard?range=${range}`} className="ghost">
            Refresh
          </a>
          <a href="/" className="ghost">
            Open the app
          </a>
          <form action={signOut}>
            <button type="submit" className="ghost">
              Sign out
            </button>
          </form>
        </nav>
      </header>

      {!data ? (
        <p className="empty">No metrics yet. Check that DATABASE_URL is set, then use the app once.</p>
      ) : (
        <Body data={data} range={range} />
      )}
    </main>
  );
}

function Body({ data, range }: { data: Report; range: Range }) {
  const t = data.totals;
  const errorRate = t.requests ? (t.requestErrors / t.requests) * 100 : 0;
  return (
    <>
      <section className="tiles" aria-label="Totals">
        <Tile label="API requests" value={fmt(t.requests)} sub={`${fmt(t.orders)} orders`} />
        <Tile label="Error rate" value={`${errorRate.toFixed(1)}%`} sub={`${fmt(t.requestErrors)} failed requests`} />
        <Tile label="Function runs" value={fmt(t.runs)} sub={`${fmt(t.runFailures)} failed`} />
        <Tile label="Households" value={fmt(t.households)} sub="distinct visitors" />
        <Tile label="Requests p95" value={ms(t.p95Request)} sub="95% finish faster" />
        <Tile label="Bot blocks" value={fmt(t.botBlocks)} sub={process.env.BOTID === "off" ? "bot check paused" : "bot check on"} />
      </section>

      <section className="box">
        <h2>Requests over time</h2>
        <Columns timeline={fill(data.timeline, range)} range={range} />
      </section>

      <div className="two">
        <Table
          title="Requests by action"
          head={["Action", "Calls", "Errors", "p50", "p95"]}
          rows={data.actions.map((r) => [r.name, fmt(r.calls), fmt(r.errors), ms(r.p50), ms(r.p95)])}
        />
        <Table
          title="Services hit"
          head={["Service", "Calls", "Errors", "p50", "p95"]}
          rows={data.services.map((r) => [r.name, fmt(r.calls), fmt(r.errors), ms(r.p50), ms(r.p95)])}
        />
        <Table
          title="Function runs"
          head={["Function", "Done", "Failed", "Retries", "Avg"]}
          rows={data.functions.map((r) => [r.name, fmt(r.completed), fmt(r.failed), fmt(r.retries), ms(r.avg_ms)])}
        />
        <Table
          title="Slowest steps"
          head={["Step", "Runs", "Retries", "p95"]}
          rows={data.steps.map((r) => [r.name, fmt(r.runs), fmt(r.retries), ms(r.p95)])}
        />
      </div>

      <Table
        title="Recent problems"
        head={["When", "Kind", "Name", "Status", "Order", "Message"]}
        rows={data.failures.map((r) => [ago(r.at), r.kind, r.name, r.status, r.order_id ?? "", r.message ?? ""])}
        empty="Nothing failed in this range."
      />
    </>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="tile">
      <span className="tile-label">{label}</span>
      <span className="tile-value">{value}</span>
      <span className="tile-sub">{sub}</span>
    </div>
  );
}

function Columns({ timeline, range }: { timeline: Report["timeline"]; range: Range }) {
  const max = Math.max(1, ...timeline.map((b) => b.requests));
  const total = timeline.reduce((s, b) => s + b.requests, 0);
  if (!total) return <p className="empty">No requests in the last {range}.</p>;
  const ticks = [0, Math.floor(timeline.length / 2), timeline.length - 1];
  return (
    <figure className="chart">
      <div className="plot">
        <span className="y-max">{fmt(max)}</span>
        {timeline.map((b) => (
          <div key={b.bucket} className="slot" tabIndex={0} aria-label={`${when(b.bucket, range)}: ${b.requests} requests, ${b.errors} errors`}>
            <span className="col" style={{ height: `${(b.requests / max) * 100}%` }} />
            <span className="tip">
              {when(b.bucket, range)}
              <br />
              {fmt(b.requests)} requests · {fmt(b.errors)} errors
            </span>
          </div>
        ))}
      </div>
      <div className="x-axis">
        {ticks.map((i) => (
          <span key={i}>{when(timeline[i].bucket, range)}</span>
        ))}
      </div>
      <details>
        <summary>Show as a table</summary>
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Requests</th>
              <th>Errors</th>
            </tr>
          </thead>
          <tbody>
            {timeline
              .filter((b) => b.requests)
              .map((b) => (
                <tr key={b.bucket}>
                  <td>{when(b.bucket, range)}</td>
                  <td>{fmt(b.requests)}</td>
                  <td>{fmt(b.errors)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function Table({ title, head, rows, empty = "No data in this range." }: { title: string; head: string[]; rows: unknown[][]; empty?: string }) {
  return (
    <section className="box">
      <h2>{title}</h2>
      {rows.length === 0 ? (
        <p className="empty">{empty}</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {head.map((h, i) => (
                  <th key={h} className={i > 0 && i < 5 && title !== "Recent problems" ? "num" : undefined}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j} className={j > 0 && j < 5 && title !== "Recent problems" ? "num" : undefined}>
                      {String(cell ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function fill(timeline: Report["timeline"], range: Range) {
  const step = range === "1h" ? 60_000 : range === "24h" ? 3_600_000 : 86_400_000;
  const count = range === "1h" ? 60 : range === "24h" ? 24 : 7;
  const end = Math.floor(Date.now() / step) * step;
  const byTime = new Map(timeline.map((b) => [Date.parse(b.bucket), b]));
  return Array.from({ length: count }, (_, i) => {
    const at = end - (count - 1 - i) * step;
    return byTime.get(at) ?? { bucket: new Date(at).toISOString(), requests: 0, errors: 0 };
  });
}

function when(iso: string, range: Range) {
  const options: Intl.DateTimeFormatOptions =
    range === "7d" ? { month: "short", day: "numeric" } : { hour: "numeric", minute: range === "1h" ? "2-digit" : undefined };
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: TIME_ZONE }).format(new Date(iso));
}

function ago(value: unknown) {
  const seconds = Math.round((Date.now() - new Date(String(value)).getTime()) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)} h ago`;
  return `${Math.round(seconds / 86400)} d ago`;
}

function fmt(value: unknown) {
  return new Intl.NumberFormat("en-US", { notation: Number(value) >= 10_000 ? "compact" : "standard" }).format(Number(value ?? 0));
}

function ms(value: unknown) {
  if (value === null || value === undefined) return "–";
  const n = Number(value);
  return n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${Math.round(n)} ms`;
}
