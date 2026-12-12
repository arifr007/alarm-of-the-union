import { sql } from "./metrics";

export const RANGES = { "1h": 1, "24h": 24, "7d": 168 } as const;
export type Range = keyof typeof RANGES;

type Row = Record<string, string | number | null>;

export type Report = {
  totals: { requests: number; requestErrors: number; botBlocks: number; runs: number; runFailures: number; households: number; orders: number; p95Request: number | null };
  timeline: { bucket: string; requests: number; errors: number }[];
  actions: Row[];
  functions: Row[];
  services: Row[];
  steps: Row[];
  failures: Row[];
};

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));

export async function report(range: Range): Promise<Report | null> {
  if (!sql) return null;
  const hours = RANGES[range];
  const since = new Date(Date.now() - hours * 3_600_000).toISOString();
  const bucket = hours <= 1 ? "minute" : hours <= 24 ? "hour" : "day";
  try {
    const [totals, timeline, actions, functions, services, steps, failures] = await Promise.all([
      sql`
        select
          count(*) filter (where kind = 'request') as requests,
          count(*) filter (where kind = 'request' and left(status, 1) in ('4', '5')) as request_errors,
          count(*) filter (where kind = 'request' and status = '403') as bot_blocks,
          count(*) filter (where kind = 'run' and status in ('completed', 'failed')) as runs,
          count(*) filter (where kind = 'run' and status = 'failed') as run_failures,
          count(distinct household_id) as households,
          count(distinct order_id) as orders,
          percentile_cont(0.95) within group (order by duration_ms) filter (where kind = 'request') as p95_request
        from alarm_metrics where at > ${since}`,
      sql`
        select date_trunc(${bucket}, at) as bucket,
          count(*) filter (where kind = 'request') as requests,
          count(*) filter (where kind = 'request' and left(status, 1) in ('4', '5')) as errors
        from alarm_metrics where at > ${since} group by 1 order by 1`,
      sql`
        select name, count(*) as calls,
          count(*) filter (where left(status, 1) in ('4', '5')) as errors,
          round(percentile_cont(0.5) within group (order by duration_ms)) as p50,
          round(percentile_cont(0.95) within group (order by duration_ms)) as p95
        from alarm_metrics where kind = 'request' and at > ${since} group by name order by calls desc`,
      sql`
        select name,
          count(*) filter (where status = 'completed') as completed,
          count(*) filter (where status = 'failed') as failed,
          count(*) filter (where status = 'retrying') as retries,
          round(avg(duration_ms) filter (where status = 'completed')) as avg_ms
        from alarm_metrics where kind = 'run' and at > ${since} group by name order by completed desc`,
      sql`
        select service as name, count(*) as calls,
          count(*) filter (where status = 'error') as errors,
          round(percentile_cont(0.5) within group (order by duration_ms)) as p50,
          round(percentile_cont(0.95) within group (order by duration_ms)) as p95
        from alarm_metrics where kind = 'service' and at > ${since} group by service order by calls desc`,
      sql`
        select name, count(*) as runs,
          count(*) filter (where status <> 'ok') as retries,
          round(percentile_cont(0.95) within group (order by duration_ms)) as p95
        from alarm_metrics where kind = 'step' and at > ${since} group by name order by p95 desc nulls last limit 10`,
      sql`
        select at, kind, name, status, order_id, detail->>'message' as message
        from alarm_metrics
        where at > ${since} and (status in ('failed', 'error', 'retrying') or (kind = 'request' and left(status, 1) in ('4', '5')))
        order by at desc limit 25`,
    ]);
    const t = totals[0] ?? {};
    return {
      totals: {
        requests: num(t.requests),
        requestErrors: num(t.request_errors),
        botBlocks: num(t.bot_blocks),
        runs: num(t.runs),
        runFailures: num(t.run_failures),
        households: num(t.households),
        orders: num(t.orders),
        p95Request: t.p95_request === null ? null : Math.round(Number(t.p95_request)),
      },
      timeline: timeline.map((r) => ({ bucket: new Date(r.bucket as string).toISOString(), requests: num(r.requests), errors: num(r.errors) })),
      actions: actions as Row[],
      functions: functions as Row[],
      services: services as Row[],
      steps: steps as Row[],
      failures: failures as Row[],
    };
  } catch {
    return null;
  }
}
