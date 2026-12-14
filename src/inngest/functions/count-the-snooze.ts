import { mark } from "@/lib/board";
import { store } from "@/lib/store";
import { inngest } from "@/inngest/client";
import { pressLog, snoozePressed } from "@/inngest/events";

export const countTheSnooze = inngest.createFunction(
  {
    id: "count-the-snooze",
    triggers: [snoozePressed],
    debounce: { key: "event.data.householdId", period: "3s" },
  },
  async ({ event, step }) => {
    const { householdId } = event.data;

    const headline = await step.run("end-the-filibuster", async () => {
      const taps = Number((await store.read(householdId)).meta.pendingTaps ?? 0);
      await store.bumpMeta(householdId, "pendingTaps", -taps);
      const snoozes = await store.bumpMeta(householdId, "snoozesCounted");
      const note = `${taps} frantic tap${taps === 1 ? "" : "s"} became snooze #${snoozes}. The filibuster is over.`;
      await mark(householdId, 8, "done", note);
      return `Snooze #${snoozes} granted after a ${taps}-tap filibuster.`;
    });

    await step.sendEvent("tell-the-press", pressLog.create({ householdId, headline }));
  },
);
