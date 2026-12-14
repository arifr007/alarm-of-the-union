"use server";

import { getSubscriptionToken } from "inngest/realtime";
import { inngest } from "@/inngest/client";
import { household } from "@/lib/household";
import { liveChannel } from "@/lib/realtime";

export async function liveToken() {
  const ch = liveChannel(await household());
  const token = await getSubscriptionToken(inngest, { channel: ch, topics: ["tick"] });
  return { channel: ch.name as string, topics: ["tick"] as string[], key: token.key, apiBaseUrl: token.apiBaseUrl };
}
