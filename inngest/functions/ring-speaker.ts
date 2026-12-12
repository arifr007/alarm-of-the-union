import { RetryAfterError } from "inngest";
import { mark } from "../../lib/board";
import { callSpeakerGateway } from "../../lib/fakes";
import { measure } from "../../lib/metrics";
import { store } from "../../lib/store";
import { inngest } from "../client";
import { invokedToRing } from "../events";

export const ringSpeaker = inngest.createFunction(
  {
    id: "ring-speaker",
    retries: 3,
    triggers: [invokedToRing],
    throttle: { key: "event.data.householdId", limit: 4, period: "10s" },
  },
  async ({ event, step, attempt }) => {
    const { householdId, room, chaos } = event.data;

    return step.run("ring", async () => {
      const call = await store.bumpMeta(householdId, "speakerCalls");
      const reply = await measure(
        "speaker-gateway",
        { householdId },
        () => callSpeakerGateway({ room, chaos, attempt }),
        (r) => String(r.status),
      );
      if (reply.status === 429) {
        await mark(householdId, 2, "retrying", `Speaker Gateway said "429, busy". Retrying in ${reply.retryAfterSeconds} seconds, as asked.`);
        throw new RetryAfterError("Speaker Gateway: 429, busy", `${reply.retryAfterSeconds}s`);
      }
      await mark(householdId, 7, "done", `Speaker call #${call} let through the throttle: ${room}.`);
      return reply;
    });
  },
);
