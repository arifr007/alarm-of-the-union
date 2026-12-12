import * as Sentry from "@sentry/nextjs";
import { Middleware } from "inngest";
import { record } from "../lib/metrics";

type Ctx = { runId: string; attempt: number; event: { ts?: number; data?: Record<string, unknown> } };
type Fn = { id(): string };
type StepInfo = { hashedId: string; stepType: string; options: { id: string } };

const startedAt = new Map<string, number>();

function ids(ctx: Ctx) {
  const data = ctx.event.data ?? {};
  const pick = (key: string) => (typeof data[key] === "string" ? (data[key] as string) : undefined);
  return { householdId: pick("householdId"), orderId: pick("orderId"), runId: ctx.runId, attempt: ctx.attempt };
}

function stepMetric(ctx: Ctx, fn: Fn, step: StepInfo, status: string, error?: Error) {
  const key = `${ctx.runId}:${step.hashedId}`;
  const start = startedAt.get(key);
  startedAt.delete(key);
  record({
    kind: "step",
    name: `${fn.id()}/${step.options.id}`,
    status,
    durationMs: start ? Date.now() - start : undefined,
    detail: { stepType: step.stepType, ...(error ? { message: error.message } : {}) },
    ...ids(ctx),
  });
}

function runMetric(ctx: Ctx, fn: Fn, status: string, error?: Error) {
  record({
    kind: "run",
    name: fn.id(),
    status,
    durationMs: ctx.event.ts ? Date.now() - ctx.event.ts : undefined,
    detail: error ? { message: error.message } : undefined,
    ...ids(ctx),
  });
}

export class MetricsMiddleware extends Middleware.BaseMiddleware {
  readonly id = "alarm:metrics";

  onStepStart({ ctx, stepInfo }: Middleware.OnStepStartArgs) {
    startedAt.set(`${ctx.runId}:${stepInfo.hashedId}`, Date.now());
  }

  onStepComplete({ ctx, fn, stepInfo }: Middleware.OnStepCompleteArgs) {
    stepMetric(ctx as Ctx, fn as Fn, stepInfo as StepInfo, "ok");
  }

  onStepError({ ctx, fn, stepInfo, error, isFinalAttempt }: Middleware.OnStepErrorArgs) {
    stepMetric(ctx as Ctx, fn as Fn, stepInfo as StepInfo, isFinalAttempt ? "failed" : "retrying", error as Error);
  }

  onRunComplete({ ctx, fn }: Middleware.OnRunCompleteArgs) {
    runMetric(ctx as Ctx, fn as Fn, "completed");
  }

  onRunError({ ctx, fn, error, isFinalAttempt }: Middleware.OnRunErrorArgs) {
    runMetric(ctx as Ctx, fn as Fn, isFinalAttempt ? "failed" : "retrying", error as Error);
    const expected = error.name === "NonRetriableError" || error.message.includes("Vetoed");
    if (isFinalAttempt && !expected) Sentry.captureException(error, { tags: { inngestFunction: (fn as Fn).id() } });
  }
}
