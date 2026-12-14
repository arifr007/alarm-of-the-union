import * as Sentry from "@sentry/nextjs";
import { NonRetriableError } from "inngest";
import { mark } from "@/lib/board";
import { CABINET } from "@/lib/cabinet";
import { ALARM_DELAY_SECONDS, APPROVAL_TIMEOUT, alarmTime } from "@/lib/config";
import { checkCalendar, checkWeather } from "@/lib/fakes";
import { measure } from "@/lib/metrics";
import { store } from "@/lib/store";
import { inngest } from "@/inngest/client";
import { alarmRequested, dayOffDeclared, memberWake, orderSigned, orderVetoed } from "@/inngest/events";
import { composeWakeMessage } from "@/inngest/functions/compose-wake-message";
import { ringSpeaker } from "@/inngest/functions/ring-speaker";

const SAME_ORDER = "async.data.orderId == event.data.orderId && async.data.householdId == event.data.householdId";

export const executiveOrder = inngest.createFunction(
  {
    id: "executive-order",
    triggers: [alarmRequested],
    optimizeParallelism: false,
    concurrency: [{ key: "event.data.householdId", limit: 1 }],
    cancelOn: [{ event: dayOffDeclared, match: "data.householdId" }],
    onFailure: async ({ event, error, step }) => {
      const { householdId, orderId } = event.data.event.data;
      await step.run("record-the-outcome", async () => {
        const vetoed = error.message.includes("Vetoed");
        if (!vetoed) Sentry.captureException(error, { tags: { orderId } });
        const note = vetoed ? "Vetoed by the First Lady." : "Something went wrong in the West Wing, so the order was stopped.";
        await store.setOrder(householdId, orderId, { status: vetoed ? "vetoed" : "failed", note });
        await store.log(householdId, `Executive Order ${orderId} ended: ${note}`);
      });
    },
  },
  async ({ event, step, attempt }) => {
    const { householdId, orderId, chaos } = event.data;

    await step.run("check-calendar", async () => {
      await store.startNewRun(householdId, orderId);
      await store.setOrder(householdId, orderId, { status: "running", note: "In the Oval Office." });
      await mark(householdId, 1, "running", "Checking the family calendar.");
      return measure("calendar", { householdId, orderId }, checkCalendar);
    });

    await step.run("check-weather", async () => {
      try {
        const weather = await measure("weather", { householdId, orderId }, () => checkWeather({ chaos, attempt }));
        await mark(householdId, 1, "running", `Weather checked: ${weather.forecast}`);
        return weather;
      } catch (error) {
        await mark(householdId, 1, "retrying", "The weather service fogged up. Only this one step is retrying.");
        throw error;
      }
    });

    await step.run("draft-executive-order", () =>
      mark(householdId, 1, "running", `Drafting Executive Order ${orderId}: "The alarm shall ring at 6:30 a.m."`),
    );

    const speech = await step.invoke("compose-wake-message", {
      function: composeWakeMessage,
      data: { householdId, orderId },
    });

    await step.run("file-executive-order", async () => {
      await store.setOrder(householdId, orderId, {
        status: "awaiting-signature",
        note: `Waiting for the First Lady (up to ${APPROVAL_TIMEOUT}).`,
      });
      await mark(householdId, 1, "done", "Calendar, weather, draft and filing each ran as their own durable step.");
      await mark(householdId, 4, "waiting", `Paused for the First Lady's signature. Timeout: ${APPROVAL_TIMEOUT}.`);
    });

    const decision = await Promise.race([
      step.waitForEvent("wait-for-signature", { event: orderSigned, if: SAME_ORDER, timeout: APPROVAL_TIMEOUT }),
      step.waitForEvent("wait-for-veto", { event: orderVetoed, if: SAME_ORDER, timeout: APPROVAL_TIMEOUT }),
    ]);

    if (decision === null) {
      await step.run("record-veto-by-silence", async () => {
        await store.setOrder(householdId, orderId, { status: "vetoed-by-silence", note: "Nobody signed in time." });
        await mark(householdId, 4, "done", "Nobody answered in time. Vetoed by silence.");
      });
      return { status: "vetoed-by-silence" };
    }

    if (decision.name === orderVetoed.name) {
      await step.run("accept-the-veto", async () => {
        await mark(householdId, 4, "done", "The First Lady answered: veto.");
        await mark(householdId, 2, "failed", "Vetoed! NonRetriableError thrown, so Inngest stops for good. No retries.");
        throw new NonRetriableError("Vetoed by the First Lady");
      });
    }

    const alarmAt = await step.run("set-the-alarm", async () => {
      const at = alarmTime(new Date());
      const label = ALARM_DELAY_SECONDS === "real" ? "6:30 a.m. tomorrow" : `6:30 a.m. (demo: ${ALARM_DELAY_SECONDS} seconds from now)`;
      await store.setOrder(householdId, orderId, { status: "sleeping", alarmAt: at, note: `Signed. Sleeping until ${label}.` });
      await mark(householdId, 4, "done", "Signed by the First Lady.");
      await mark(householdId, 5, "waiting", `Sleeping until ${label}. A Snow Day would cancel this.`);
      return at;
    });

    await step.sleepUntil("sleep-until-0630", alarmAt);

    await step.run("good-morning", async () => {
      await store.setOrder(householdId, orderId, { status: "ringing", note: "It is 6:30. Ringing." });
      await mark(householdId, 5, "done", "Woke up on time. No snow day was declared.");
    });

    await step.invoke("ring-speaker", {
      function: ringSpeaker,
      data: { householdId, room: "the Oval Office hallway", chaos },
    });

    await step.run("brief-the-cabinet", async () => {
      await mark(householdId, 2, "done", chaos ? "Speaker Gateway recovered after its 429." : "No vetoes, no 429s. Nothing to fail fast on.");
      for (const member of CABINET) {
        await store.setMember(householdId, member.id, { status: "queued", note: "Waiting for a knock." });
      }
      await mark(householdId, 9, "running", `Fanning out ${CABINET.length} member.wake events, one per cabinet member.`);
    });

    await step.sendEvent(
      "wake-the-cabinet",
      CABINET.map((member) =>
        memberWake.create({
          householdId,
          orderId,
          memberId: member.id,
          message: speech.text,
        }),
      ),
    );

    await step.run("close-the-order", async () => {
      await store.setOrder(householdId, orderId, { status: "waking", note: "The alarm rang. The cabinet is being woken." });
    });

    return { status: "rang", alarmAt, variant: speech.variant };
  },
);
