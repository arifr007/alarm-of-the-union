import { neon } from "@neondatabase/serverless";
import { waitUntil } from "@vercel/functions";

export type Metric = {
  kind: "run" | "step" | "service" | "request";
  name: string;
  status: string;
  durationMs?: number;
  householdId?: string;
  orderId?: string;
  runId?: string;
  attempt?: number;
  service?: string;
  detail?: Record<string, unknown>;
};

type Ids = { householdId?: string; orderId?: string };

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
export const sql = url ? neon(url) : null;
let table: Promise<unknown> | null = null;

function ensureTable() {
  table ??= sql!`
    create table if not exists alarm_metrics (
      id bigserial primary key,
      at timestamptz not null default now(),
      kind text not null,
      name text not null,
      status text not null,
      duration_ms integer,
      household_id text,
      order_id text,
      run_id text,
      attempt integer,
      service text,
      detail jsonb
    )`;
  return table;
}

async function write(m: Metric) {
  try {
    await ensureTable();
    await sql!`
      insert into alarm_metrics (kind, name, status, duration_ms, household_id, order_id, run_id, attempt, service, detail)
      values (${m.kind}, ${m.name}, ${m.status}, ${m.durationMs ?? null}, ${m.householdId ?? null}, ${m.orderId ?? null},
              ${m.runId ?? null}, ${m.attempt ?? null}, ${m.service ?? null}, ${m.detail ? JSON.stringify(m.detail) : null})`;
  } catch {
    table = null;
  }
}

export function record(m: Metric) {
  if (!sql) return;
  try {
    waitUntil(write(m));
  } catch {}
}

export async function measure<T>(service: string, ids: Ids, call: () => Promise<T>, statusOf?: (result: T) => string) {
  const start = Date.now();
  try {
    const result = await call();
    record({ kind: "service", name: service, service, status: statusOf?.(result) ?? "ok", durationMs: Date.now() - start, ...ids });
    return result;
  } catch (error) {
    record({
      kind: "service",
      name: service,
      service,
      status: "error",
      durationMs: Date.now() - start,
      detail: { message: error instanceof Error ? error.message : String(error) },
      ...ids,
    });
    throw error;
  }
}
