import { experiment } from "inngest";
import { mark } from "@/lib/board";
import { writeWakeMessage } from "@/lib/fakes";
import { measure } from "@/lib/metrics";
import { store } from "@/lib/store";
import { inngest } from "@/inngest/client";
import { invokedToCompose } from "@/inngest/events";
import { scoreDadGotUp } from "@/inngest/functions/score-dad-got-up";

export const composeWakeMessage = inngest.createFunction(
  { id: "compose-wake-message", retries: 3, triggers: [invokedToCompose] },
  async ({ event, step, group, defer }) => {
    const { householdId, orderId } = event.data;

    await step.run("brief-the-speechwriter", async () => {
      await mark(householdId, 3, "running", "Invoked compose-wake-message to write the speech.");
      await mark(householdId, 12, "running", "Flipping a coin: Gentle Morning Show or Drill Sergeant?");
    });

    const { result, variant, experimentRef } = await group.experiment("wake-message-tone", {
      variants: {
        "gentle-morning-show": () =>
          step.run("write-gentle-morning-show", () =>
            measure("speechwriter", { householdId, orderId }, () => writeWakeMessage("gentle-morning-show")),
          ),
        "drill-sergeant": () =>
          step.run("write-drill-sergeant", () =>
            measure("speechwriter", { householdId, orderId }, () => writeWakeMessage("drill-sergeant")),
          ),
      },
      select: experiment.weighted({ "gentle-morning-show": 50, "drill-sergeant": 50 }),
    });

    await step.score("score-length", {
      name: "fits-on-a-cereal-box",
      value: result.text.length <= 120,
    });

    defer("score-dad-got-up", {
      function: scoreDadGotUp,
      data: { householdId, orderId },
      experiment: experimentRef,
    });

    await step.run("hand-over-the-speech", async () => {
      await store.setOrder(householdId, orderId, { variant, message: result.text });
      await mark(householdId, 12, "waiting", `Variant "${variant}" chosen. Now scoring whether Dad gets up.`);
      await mark(householdId, 3, "done", "The speechwriter returned the speech to the Oval Office.");
    });

    return { variant, text: result.text };
  },
);
