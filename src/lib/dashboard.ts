import { sql } from "@/lib/metrics";

export const RANGES = { "1h": 1, "24h": 24, "7d": 168 } as const;
export type Range = keyof typeof RANGES;

const AUTOMATION = "(coalesce(household_id, '') like 'sim-%' or name like 'simulate-household%')";
export const SOURCES = {
  all: "alarm_metrics",
  people: `(select * from alarm_metrics where not ${AUTOMATION})`,
  automation: `(select * from alarm_metrics where ${AUTOMATION})`,
} as const;
export type Source = keyof typeof SOURCES;

type Row = Record<string, string | number | null>;

export type Totals = {
  requests: number;
  requestErrors: number;
  serverErrors: number;
  botBlocks: number;
  households: number;
  orders: number;
  runs: number;
  runFailures: number;
  retries: number;
  serviceCalls: number;
  serviceErrors: number;
  p50: number | null;
  p95: number | null;
};

export type Point = {
  at: string;
  requests: number;
  errors: number;
  households: number;
  p50: number | null;
  p95: number | null;
  orders: number;
  signed: number;
  vetoed: number;
  snowDays: number;
  runs: number;
  runFailures: number;
  retries: number;
};

export type Report = {
  range: Range;
  source: Source;
  generatedAt: string;
  totals: Totals;
  previous: Totals;
  timeline: Point[];
  journey: { requested: number; drafted: number; signed: number; rang: number; cabinet: number; dadUp: number; vetoed: number; silent: number; snowDays: number };
  decisions: { samples: number; median: number | null; p90: number | null; buckets: { label: string; count: number }[] };
  wakeUp: { samples: number; median: number | null };
  experiment: { variant: string; orders: number; rang: number; dadUp: number }[];
  heatmap: { day: number; hour: number; count: number }[];
  botChecks: { check: string; count: number }[];
  actions: Row[];
  functions: Row[];
  steps: Row[];
  services: Row[];
  failures: Row[];
};

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const opt = (v: unknown) => (v === null || v === undefined ? null : Math.round(Number(v)));
const TZ = process.env.DASHBOARD_TIME_ZONE || "Asia/Jakarta";

function totals(r: Row | undefined): Totals {
  return {
    requests: num(r?.requests),
    requestErrors: num(r?.request_errors),
    serverErrors: num(r?.server_errors),
    botBlocks: num(r?.bot_blocks),
    households: num(r?.households),
    orders: num(r?.orders),
    runs: num(r?.runs),
    runFailures: num(r?.run_failures),
    retries: num(r?.retries),
    serviceCalls: num(r?.service_calls),
    serviceErrors: num(r?.service_errors),
    p50: opt(r?.p50),
    p95: opt(r?.p95),
  };
}

export async function report(range: Range, source: Source = "all"): Promise<Report | null> {
  if (!sql) return null;
  const t = sql.unsafe(SOURCES[source]);
  const hours = RANGES[range];
  const now = Date.now();
  const since = new Date(now - hours * 3_600_000).toISOString();
  const before = new Date(now - 2 * hours * 3_600_000).toISOString();
  const week = new Date(now - 168 * 3_600_000).toISOString();
  const unit = hours <= 1 ? "minute" : "hour";
  const step = `1 ${unit}`;
  try {
    const [periods, timeline, journey, decisions, wakeUp, experiment, heatmap, botChecks, actions, functions, steps, services, failures] =
      await Promise.all([
        sql`
          select at > ${since} as current,
            count(*) filter (where kind = 'request') as requests,
            count(*) filter (where kind = 'request' and left(status, 1) in ('4', '5')) as request_errors,
            count(*) filter (where kind = 'request' and left(status, 1) = '5') as server_errors,
            count(*) filter (where kind = 'request' and status = '403') as bot_blocks,
            count(distinct household_id) filter (where kind = 'request') as households,
            count(*) filter (where kind = 'request' and name = 'sign-executive-order' and status = '200') as orders,
            count(*) filter (where kind = 'run' and status in ('completed', 'failed')) as runs,
            count(*) filter (where kind = 'run' and status = 'failed') as run_failures,
            count(*) filter (where kind = 'step' and status = 'retrying') as retries,
            count(*) filter (where kind = 'service') as service_calls,
            count(*) filter (where kind = 'service' and (status = 'error' or left(status, 1) in ('4', '5'))) as service_errors,
            percentile_cont(0.5) within group (order by duration_ms) filter (where kind = 'request') as p50,
            percentile_cont(0.95) within group (order by duration_ms) filter (where kind = 'request') as p95
          from ${t} alarm_metrics where at > ${before} group by 1`,
        sql`
          with b as (
            select generate_series(date_trunc(${unit}, ${since}::timestamptz), date_trunc(${unit}, now()), ${step}::interval) as at
          )
          select b.at,
            count(m.id) filter (where m.kind = 'request') as requests,
            count(m.id) filter (where m.kind = 'request' and left(m.status, 1) in ('4', '5')) as errors,
            count(distinct m.household_id) filter (where m.kind = 'request') as households,
            percentile_cont(0.5) within group (order by m.duration_ms) filter (where m.kind = 'request') as p50,
            percentile_cont(0.95) within group (order by m.duration_ms) filter (where m.kind = 'request') as p95,
            count(m.id) filter (where m.kind = 'request' and m.name = 'sign-executive-order' and m.status = '200') as orders,
            count(m.id) filter (where m.kind = 'step' and m.name = 'executive-order/set-the-alarm' and m.status = 'ok') as signed,
            count(m.id) filter (where m.kind = 'step' and m.name in ('executive-order/accept-the-veto', 'executive-order/record-veto-by-silence') and m.status <> 'retrying') as vetoed,
            count(m.id) filter (where m.kind = 'request' and m.name = 'snow-day' and m.status = '200') as snow_days,
            count(m.id) filter (where m.kind = 'run' and m.status in ('completed', 'failed')) as runs,
            count(m.id) filter (where m.kind = 'run' and m.status = 'failed') as run_failures,
            count(m.id) filter (where m.kind = 'step' and m.status = 'retrying') as retries
          from b left join ${t} m on m.at >= b.at and m.at < b.at + ${step}::interval and m.at > ${since}
          group by b.at order by b.at`,
        sql`
          select
            count(*) filter (where kind = 'request' and name = 'sign-executive-order' and status = '200') as requested,
            count(distinct order_id) filter (where kind = 'step' and name = 'executive-order/file-executive-order' and status = 'ok') as drafted,
            count(distinct order_id) filter (where kind = 'step' and name = 'executive-order/set-the-alarm' and status = 'ok') as signed,
            count(distinct order_id) filter (where kind = 'step' and name = 'executive-order/good-morning' and status = 'ok') as rang,
            count(distinct order_id) filter (where kind = 'step' and name = 'executive-order/brief-the-cabinet' and status = 'ok') as cabinet,
            count(distinct order_id) filter (where kind = 'request' and name = 'got-up' and status = '200' and detail->>'memberId' = 'dad') as dad_up,
            count(distinct order_id) filter (where kind = 'step' and name = 'executive-order/accept-the-veto') as vetoed,
            count(distinct order_id) filter (where kind = 'step' and name = 'executive-order/record-veto-by-silence' and status = 'ok') as silent,
            count(*) filter (where kind = 'request' and name = 'snow-day' and status = '200') as snow_days
          from ${t} alarm_metrics where at > ${since}`,
        sql`
          with filed as (
            select order_id, min(at) as at from ${t} alarm_metrics
            where kind = 'step' and name = 'executive-order/file-executive-order' and status = 'ok' and at > ${since} group by order_id
          ),
          decided as (
            select order_id, min(at) as at from ${t} alarm_metrics
            where kind = 'request' and name in ('sign', 'veto') and status = '200' and at > ${since} group by order_id
          ),
          d as (select extract(epoch from decided.at - filed.at) as s from filed join decided using (order_id) where decided.at >= filed.at)
          select count(*) as samples,
            percentile_cont(0.5) within group (order by s) as median,
            percentile_cont(0.9) within group (order by s) as p90,
            count(*) filter (where s < 10) as b10,
            count(*) filter (where s >= 10 and s < 30) as b30,
            count(*) filter (where s >= 30 and s < 60) as b60,
            count(*) filter (where s >= 60) as b120
          from d`,
        sql`
          with rang as (
            select order_id, min(at) as at from ${t} alarm_metrics
            where kind = 'step' and name = 'executive-order/good-morning' and status = 'ok' and at > ${since} group by order_id
          ),
          up as (
            select order_id, min(at) as at from ${t} alarm_metrics
            where kind = 'request' and name = 'got-up' and status = '200' and detail->>'memberId' = 'dad' and at > ${since} group by order_id
          )
          select count(*) as samples, percentile_cont(0.5) within group (order by extract(epoch from up.at - rang.at)) as median
          from rang join up using (order_id) where up.at >= rang.at`,
        sql`
          with v as (
            select distinct on (order_id) order_id,
              case when name like '%drill-sergeant' then 'Drill Sergeant' else 'Gentle Morning Show' end as variant
            from ${t} alarm_metrics
            where kind = 'step' and name in ('compose-wake-message/write-drill-sergeant', 'compose-wake-message/write-gentle-morning-show')
              and status = 'ok' and order_id is not null and at > ${since}
            order by order_id, at
          )
          select v.variant, count(*) as orders,
            count(*) filter (where exists (select 1 from ${t} m where m.order_id = v.order_id and m.kind = 'step' and m.name = 'executive-order/good-morning' and m.status = 'ok')) as rang,
            count(*) filter (where exists (select 1 from ${t} m where m.order_id = v.order_id and m.kind = 'request' and m.name = 'got-up' and m.status = '200' and m.detail->>'memberId' = 'dad')) as dad_up
          from v group by v.variant order by v.variant`,
        sql`
          select extract(isodow from at at time zone ${TZ})::int as day, extract(hour from at at time zone ${TZ})::int as hour, count(*) as count
          from ${t} alarm_metrics where kind = 'request' and at > ${week} group by 1, 2`,
        sql`
          select coalesce(detail->>'botCheck', 'not recorded') as check, count(*) as count
          from ${t} alarm_metrics where kind = 'request' and at > ${since} group by 1 order by 2 desc`,
        sql`
          select name, count(*) as calls,
            count(*) filter (where left(status, 1) in ('4', '5')) as errors,
            round(percentile_cont(0.5) within group (order by duration_ms)) as p50,
            round(percentile_cont(0.95) within group (order by duration_ms)) as p95
          from ${t} alarm_metrics where kind = 'request' and at > ${since} group by name order by calls desc`,
        sql`
          select name,
            count(*) filter (where status = 'completed') as completed,
            count(*) filter (where status = 'failed') as failed,
            count(*) filter (where status = 'retrying') as retries,
            round(percentile_cont(0.5) within group (order by duration_ms) filter (where status = 'completed')) as p50,
            round(percentile_cont(0.95) within group (order by duration_ms) filter (where status = 'completed')) as p95
          from ${t} alarm_metrics where kind = 'run' and at > ${since} group by name order by count(*) filter (where status in ('completed', 'failed')) desc`,
        sql`
          select name, count(*) filter (where status = 'ok') as ok,
            count(*) filter (where status = 'retrying') as retries,
            count(*) filter (where status = 'failed') as failed,
            round(percentile_cont(0.5) within group (order by duration_ms)) as p50,
            round(percentile_cont(0.95) within group (order by duration_ms)) as p95
          from ${t} alarm_metrics where kind = 'step' and at > ${since} group by name order by p95 desc nulls last`,
        sql`
          select service as name, count(*) as calls,
            count(*) filter (where status = 'error' or left(status, 1) in ('4', '5')) as errors,
            round(percentile_cont(0.5) within group (order by duration_ms)) as p50,
            round(percentile_cont(0.95) within group (order by duration_ms)) as p95,
            max(duration_ms) as max
          from ${t} alarm_metrics where kind = 'service' and at > ${since} group by service order by calls desc`,
        sql`
          select at, kind, name, status, order_id, duration_ms, detail->>'message' as message
          from ${t} alarm_metrics
          where at > ${since} and (status in ('failed', 'error', 'retrying') or (kind = 'request' and left(status, 1) in ('4', '5')) or (kind = 'service' and left(status, 1) in ('4', '5')))
          order by at desc limit 100`,
      ]);
    const j = journey[0] ?? {};
    const d = decisions[0] ?? {};
    return {
      range,
      source,
      generatedAt: new Date(now).toISOString(),
      totals: totals(periods.find((r) => r.current === true)),
      previous: totals(periods.find((r) => r.current === false)),
      timeline: timeline.map((r) => ({
        at: new Date(r.at as string).toISOString(),
        requests: num(r.requests),
        errors: num(r.errors),
        households: num(r.households),
        p50: opt(r.p50),
        p95: opt(r.p95),
        orders: num(r.orders),
        signed: num(r.signed),
        vetoed: num(r.vetoed),
        snowDays: num(r.snow_days),
        runs: num(r.runs),
        runFailures: num(r.run_failures),
        retries: num(r.retries),
      })),
      journey: {
        requested: num(j.requested),
        drafted: num(j.drafted),
        signed: num(j.signed),
        rang: num(j.rang),
        cabinet: num(j.cabinet),
        dadUp: num(j.dad_up),
        vetoed: num(j.vetoed),
        silent: num(j.silent),
        snowDays: num(j.snow_days),
      },
      decisions: {
        samples: num(d.samples),
        median: opt(d.median),
        p90: opt(d.p90),
        buckets: [
          { label: "Under 10 s", count: num(d.b10) },
          { label: "10 to 30 s", count: num(d.b30) },
          { label: "30 to 60 s", count: num(d.b60) },
          { label: "Over 1 min", count: num(d.b120) },
        ],
      },
      wakeUp: { samples: num(wakeUp[0]?.samples), median: opt(wakeUp[0]?.median) },
      experiment: experiment.map((r) => ({ variant: String(r.variant), orders: num(r.orders), rang: num(r.rang), dadUp: num(r.dad_up) })),
      heatmap: heatmap.map((r) => ({ day: num(r.day), hour: num(r.hour), count: num(r.count) })),
      botChecks: botChecks.map((r) => ({ check: String(r.check), count: num(r.count) })),
      actions: actions as Row[],
      functions: functions as Row[],
      steps: steps as Row[],
      services: services as Row[],
      failures: failures as Row[],
    };
  } catch {
    return null;
  }
}
