import { createScorer } from "inngest/experimental";
import { z } from "zod";
import { mark } from "../../lib/board";
import { ALARM_DELAY_SECONDS, REACTION_TIMEOUT } from "../../lib/config";
import { inngest } from "../client";
import { memberGotUp, memberWake } from "../events";

const WAKE_WINDOW = ALARM_DELAY_SECONDS === "real" ? "3d" : "15m";

export const scoreDadGotUp = createScorer(
  inngest,
  {
    id: "score-dad-got-up",
    schema: z.object({ householdId: z.string(), orderId: z.string() }),
  },
  async ({ event, step }) => {
    const isDad = "event.data.orderId == async.data.orderId && async.data.memberId == 'dad'";

    const dadWoken = await step.waitForEvent("wait-for-dad-to-be-woken", { event: memberWake, timeout: WAKE_WINDOW, if: isDad });
    if (dadWoken === null) return null;

    const dadUp = await step.waitForEvent("wait-for-dad-to-get-up", { event: memberGotUp, timeout: REACTION_TIMEOUT, if: isDad });

    await step.run("record-the-verdict", () =>
      mark(
        event.data.householdId,
        12,
        "done",
        dadUp
          ? "Scored: Dad got up! This message earns a point in Inngest Cloud."
          : `Scored: Dad stayed in bed for ${REACTION_TIMEOUT}. No point for this message.`,
      ),
    );

    return { name: "dad-got-up", value: dadUp !== null };
  },
);
