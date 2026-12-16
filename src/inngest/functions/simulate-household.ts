import { randomBytes } from "node:crypto";
import { act } from "@/lib/actions";
import { AUTOMATION_PREFIX, automationOff, shouldVisit } from "@/lib/automation";
import { CABINET } from "@/lib/cabinet";
import { record } from "@/lib/metrics";
import { store } from "@/lib/store";
import { inngest } from "@/inngest/client";
import { automationVisit, pressLog } from "@/inngest/events";

const between = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
const chance = (p: number) => Math.random() < p;

function pick<T extends string>(weights: [T, number][]): T {
  let roll = Math.random() * weights.reduce((sum, [, w]) => sum + w, 0);
  for (const [value, w] of weights) {
    roll -= w;
    if (roll < 0) return value;
  }
  return weights[0][0];
}

async function press(householdId: string, action: string, orderId = "", body: Record<string, unknown> = {}) {
  const start = Date.now();
  const outcome = await act(action, householdId, orderId, body).catch(() => ({ status: 500, body: { ok: false, orderId: undefined } }));
  record({
    kind: "request",
    name: action,
    status: String(outcome.status),
    durationMs: Date.now() - start,
    householdId,
    orderId: orderId || undefined,
    service: "simulator",
    detail: { memberId: typeof body.memberId === "string" ? body.memberId : undefined, automation: true },
  });
  return { status: outcome.status, orderId: outcome.body.orderId ?? null };
}

export const simulateHousehold = inngest.createFunction(
  {
    id: "simulate-household",
    retries: 1,
    triggers: [automationVisit, { cron: "17 */3 * * *" }],
    singleton: { mode: "skip" },
  },
  async ({ step, runId }) => {
    const outcome = await visit();
    if (automationOff()) return { ...outcome, restMinutes: null };

    const restMinutes = await step.run("pick-a-rest", () => between(60, 120));
    await step.sleep("rest-before-the-next-visit", restMinutes * 60_000);
    await step.sendEvent(
      "schedule-the-next-visit",
      automationVisit.create({ after: runId }, { id: `visit-after-${runId}`, ts: Date.now() + 60_000 }),
    );
    return { ...outcome, restMinutes };

    async function visit() {
      const plan = await step.run("plan-the-visit", async () => {
        if (!(await shouldVisit())) return null;
        return {
          householdId: `${AUTOMATION_PREFIX}${randomBytes(16).toString("hex")}`,
          chaos: chance(0.15),
          readFor: between(4, 25),
          decision: pick([["sign", 82], ["veto", 10], ["ignore", 8]]),
          afterSigning: pick([["sleep", 55], ["snooze", 37], ["snow-day", 8]]),
          waitBefore: between(3, 15),
          snoozeTaps: between(2, 6),
          cabinetUp: CABINET.filter((m) => m.id !== "dad" && chance(0.6)).map((m) => m.id),
          dadGetsUp: chance(0.85),
          dadSleepsIn: between(5, 45),
        };
      });
      if (!plan) return { visited: false };
      const { householdId } = plan;

      await step.run("open-the-app", () => press(householdId, "new-household"));
      const { orderId } = await step.run("sign-an-executive-order", () => press(householdId, "sign-executive-order", "", { chaos: plan.chaos }));
      if (!orderId) return { visited: true, householdId, outcome: "no-order" };
      if (plan.decision === "ignore") return { visited: true, householdId, orderId, outcome: "ignored" };

      await step.sleep("read-the-order", plan.readFor * 1000);
      let decided = false;
      for (let attempt = 1; attempt <= 6 && !decided; attempt++) {
        decided = await step.run(`first-lady-decides-${attempt}`, async () => {
          const { orders } = await store.read(householdId);
          if (orders.find((o) => o.orderId === orderId)?.status !== "awaiting-signature") return false;
          await press(householdId, plan.decision, orderId);
          return true;
        });
        if (!decided) await step.sleep(`wait-for-the-draft-${attempt}`, 10_000);
      }
      if (!decided || plan.decision === "veto") return { visited: true, householdId, orderId, outcome: decided ? "vetoed" : "never-filed" };

      if (plan.afterSigning !== "sleep") {
        await step.sleep("roll-over", plan.waitBefore * 1000);
        if (plan.afterSigning === "snow-day") {
          await step.run("declare-a-snow-day", () => press(householdId, "snow-day"));
          return { visited: true, householdId, orderId, outcome: "snow-day" };
        }
        await step.run("mash-snooze", async () => {
          for (let tap = 0; tap < plan.snoozeTaps; tap++) await press(householdId, "snooze");
        });
      }

      const woken = await step.waitForEvent("wait-for-dad-to-wake", {
        event: pressLog,
        timeout: "8m",
        if: `async.data.householdId == '${householdId}' && async.data.headline == 'Dad has been woken.'`,
      });
      if (!woken) return { visited: true, householdId, orderId, outcome: "never-woke" };

      await step.run("cabinet-gets-up", async () => {
        for (const memberId of plan.cabinetUp) await press(householdId, "got-up", orderId, { memberId });
      });
      if (!plan.dadGetsUp) return { visited: true, householdId, orderId, outcome: "dad-stayed-in-bed" };

      await step.sleep("dad-sleeps-in", plan.dadSleepsIn * 1000);
      await step.run("dad-gets-up", () => press(householdId, "got-up", orderId, { memberId: "dad" }));
      return { visited: true, householdId, orderId, outcome: "household-up" };
    }
  },
);
