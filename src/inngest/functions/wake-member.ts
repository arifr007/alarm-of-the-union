import { mark } from "@/lib/board";
import { memberById } from "@/lib/cabinet";
import { knockOnDoor } from "@/lib/fakes";
import { measure } from "@/lib/metrics";
import { store } from "@/lib/store";
import { inngest } from "@/inngest/client";
import { memberWake, pressLog } from "@/inngest/events";
import { ringSpeaker } from "@/inngest/functions/ring-speaker";

export const wakeMember = inngest.createFunction(
  {
    id: "wake-member",
    triggers: [memberWake],
    concurrency: [{ key: "event.data.householdId", limit: 1 }],
    priority: {
      run: "event.data.memberId == 'kid-1' ? 600 : event.data.memberId == 'kid-2' ? 500 : event.data.memberId == 'dog' ? 300 : event.data.memberId == 'grandma' ? 200 : event.data.memberId == 'mom' ? 100 : 0",
    },
  },
  async ({ event, step }) => {
    const { householdId, orderId, memberId } = event.data;
    const member = memberById(memberId);
    const name = member?.name ?? memberId;
    const priority = member?.priority ?? 0;

    await step.run("knock-on-the-door", async () => {
      const position = await store.bumpMeta(householdId, "wakeCount");
      await store.setMember(householdId, memberId, { status: "waking", position, note: "Knock, knock." });
      await mark(householdId, 6, "running", `${name} has this household's Secret Service lane. The rest of the cabinet waits.`);
      await mark(householdId, 10, "running", `#${position} in line: ${name} (priority ${priority > 0 ? "+" : ""}${priority}).`);
      await measure("bedroom-door", { householdId, orderId }, knockOnDoor);
      await store.setMember(householdId, memberId, { status: "speaker-queued", note: "Waiting for the Speaker Gateway." });
      await mark(householdId, 7, "waiting", `${name}'s speaker call is queued. The gateway allows 4 calls per 10 seconds.`);
    });

    await step.invoke("ring-bedroom-speaker", {
      function: ringSpeaker,
      data: { householdId, room: `${name}'s room`, chaos: false },
    });

    await step.run("confirm-awake", async () => {
      await store.setMember(householdId, memberId, { status: "awake", note: "Awake. Press \"Got up\" if they really did." });
      await mark(householdId, 9, "done", `${name} was woken by their own wake-member run (order ${orderId}).`);
      if (memberId === "dad") {
        await mark(householdId, 6, "done", "The whole cabinet went through the lane one at a time. Other households never waited.");
        await mark(householdId, 10, "done", "Dad was woken dead last, as the constitution intended.");
      }
    });

    await step.sendEvent("tell-the-press", pressLog.create({ householdId, headline: `${name} has been woken.` }));
  },
);
