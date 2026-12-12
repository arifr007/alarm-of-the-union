import { createHmac, timingSafeEqual } from "node:crypto";
import { Redis } from "@upstash/redis";

export const SESSION_COOKIE = "aotu_admin";
export const SESSION_SECONDS = 8 * 60 * 60;
const MAX_FAILS = 5;
const LOCK_SECONDS = 15 * 60;

const password = () => process.env.ADMIN_PASSWORD ?? "";
export const adminEnabled = () => password().length >= 12;

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;
const memory = new Map<string, { count: number; until: number }>();

const sign = (value: string) => createHmac("sha256", password()).update(value).digest("hex");

function same(a: string, b: string) {
  const x = createHmac("sha256", "cmp").update(a).digest();
  const y = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(x, y);
}

export function passwordMatches(guess: string) {
  return adminEnabled() && same(guess, password());
}

export function newSession() {
  const expires = String(Date.now() + SESSION_SECONDS * 1000);
  return `${expires}.${sign(expires)}`;
}

export function validSession(value: string | undefined) {
  if (!adminEnabled() || !value) return false;
  const [expires, mac] = value.split(".");
  return !!expires && !!mac && Number(expires) > Date.now() && same(mac, sign(expires));
}

export async function locked(ip: string) {
  if (redis) return Number((await redis.get(`admin-fails:${ip}`)) ?? 0) >= MAX_FAILS;
  const entry = memory.get(ip);
  return !!entry && entry.until > Date.now() && entry.count >= MAX_FAILS;
}

export async function noteFailure(ip: string) {
  if (redis) {
    const p = redis.pipeline();
    p.incr(`admin-fails:${ip}`);
    p.expire(`admin-fails:${ip}`, LOCK_SECONDS);
    await p.exec();
    return;
  }
  const entry = memory.get(ip);
  const fresh = !entry || entry.until < Date.now();
  memory.set(ip, { count: fresh ? 1 : entry.count + 1, until: Date.now() + LOCK_SECONDS * 1000 });
}

export async function clearFailures(ip: string) {
  if (redis) await redis.del(`admin-fails:${ip}`);
  else memory.delete(ip);
}
