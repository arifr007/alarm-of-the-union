import { createHash } from "node:crypto";
import { waitUntil } from "@vercel/functions";
import { channel } from "inngest/realtime";
import { z } from "zod";
import { inngest } from "../inngest/client";

const live = channel({
  name: (key: string) => `aotu:${key}`,
  topics: { tick: { schema: z.object({ at: z.number() }) } },
});

const keyOf = (householdId: string) => createHash("sha256").update(householdId).digest("hex").slice(0, 24);

export const liveChannel = (householdId: string) => live(keyOf(householdId));

export function ping(householdId: string) {
  waitUntil(inngest.realtime.publish(liveChannel(householdId).tick, { at: Date.now() }).catch(() => {}));
}
