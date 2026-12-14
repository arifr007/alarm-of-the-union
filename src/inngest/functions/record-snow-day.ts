import { mark } from "@/lib/board";
import { CABINET } from "@/lib/cabinet";
import { store } from "@/lib/store";
import { inngest } from "@/inngest/client";
import { functionCancelled } from "@/inngest/events";

export const recordSnowDay = inngest.createFunction(
  {
    id: "record-snow-day",
    triggers: [{ event: functionCancelled, if: "event.data.function_id == 'alarm-of-the-union-executive-order'" }],
  },
  async ({ event, step }) => {
    const { householdId, orderId } = event.data.event.data;

    await step.run("tell-everyone-to-sleep-in", async () => {
      await store.setOrder(householdId, orderId, { status: "cancelled", note: "Snow day! The order was cancelled." });
      await mark(householdId, 5, "cancelled", "Snow day! cancelOn stopped the order. Everyone sleeps in.");
      for (const member of CABINET) {
        await store.setMember(householdId, member.id, { status: "sleeping-in", note: "Snow day." });
      }
    });
  },
);
