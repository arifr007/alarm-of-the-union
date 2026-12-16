import { redis } from "@/lib/redis";

export const AUTOMATION_PREFIX = "sim-";
export const DAILY_CAP = Math.max(0, Number(process.env.SIMULATOR_DAILY_CAP ?? 12) || 0);

const PAUSED = "aotu:automation:paused";
const memory = new Map<string, number>();

const today = () => `aotu:automation:${new Date().toISOString().slice(0, 10)}`;
export const automationOff = () => process.env.SIMULATOR === "off";

export const isAutomation = (householdId?: string | null) => Boolean(householdId?.startsWith(AUTOMATION_PREFIX));

async function paused() {
  return redis ? (await redis.get(PAUSED)) === "1" : memory.get(PAUSED) === 1;
}

async function used() {
  return redis ? Number((await redis.get(today())) ?? 0) : (memory.get(today()) ?? 0);
}

export async function automationStatus() {
  const [isPaused, count] = await Promise.all([paused(), used()]);
  return { enabled: !automationOff() && !isPaused, lockedOff: automationOff(), today: count, cap: DAILY_CAP };
}

export async function setAutomation(enabled: boolean) {
  if (redis) await (enabled ? redis.del(PAUSED) : redis.set(PAUSED, "1"));
  else memory.set(PAUSED, enabled ? 0 : 1);
  return automationStatus();
}

export async function claimVisit() {
  if (automationOff() || (await paused())) return false;
  const key = today();
  let count: number;
  if (redis) {
    count = await redis.incr(key);
    if (count === 1) await redis.expire(key, 2 * 86_400);
  } else {
    count = (memory.get(key) ?? 0) + 1;
    memory.set(key, count);
  }
  return count <= DAILY_CAP;
}
