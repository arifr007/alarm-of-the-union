import { store } from "@/lib/store";
import { inngest } from "@/inngest/client";
import { pressLog } from "@/inngest/events";

export const writePressLog = inngest.createFunction(
  {
    id: "write-press-log",
    triggers: [pressLog],
    batchEvents: { maxSize: 5, timeout: "5s", key: "event.data.householdId" },
  },
  async ({ events, step }) => {
    const householdId = events[0].data.householdId;

    return step.run("publish-press-briefing", async () => {
      const batch = `PB-${Date.now().toString(36).toUpperCase()}`;
      const inOrder = [...events].sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0));
      const entries = inOrder.map((e) => ({
        batch,
        batchSize: events.length,
        at: Date.now(),
        headline: e.data.headline,
      }));
      await store.appendPress(householdId, entries);
      return { batch, headlines: entries.length, writes: 1 };
    });
  },
);
