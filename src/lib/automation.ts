import { redis } from "@/lib/redis";

export const AUTOMATION_PREFIX = "sim-";

const PAUSED = "aotu:automation:paused";
let pausedInMemory = false;

export const automationOff = () => process.env.SIMULATOR === "off";

export const isAutomation = (householdId?: string | null) => Boolean(householdId?.startsWith(AUTOMATION_PREFIX));

async function paused() {
  return redis ? (await redis.get(PAUSED)) === "1" : pausedInMemory;
}

export async function automationStatus() {
  const isPaused = await paused();
  return { enabled: !automationOff() && !isPaused, lockedOff: automationOff() };
}

export async function setAutomation(enabled: boolean) {
  if (redis) await (enabled ? redis.del(PAUSED) : redis.set(PAUSED, "1"));
  else pausedInMemory = !enabled;
  return automationStatus();
}

export async function shouldVisit() {
  return (await automationStatus()).enabled;
}
