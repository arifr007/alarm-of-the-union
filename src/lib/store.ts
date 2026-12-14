import type { Redis } from "@upstash/redis";
import { ping } from "@/lib/realtime";
import { redis } from "@/lib/redis";

export type Status = "pending" | "running" | "waiting" | "retrying" | "done" | "failed" | "cancelled";

export type PrimitiveState = { status: Status; note: string; at: number };
export type OrderState = {
  orderId: string;
  status: string;
  note: string;
  requestedAt: number;
  updatedAt: number;
  alarmAt?: string;
  variant?: string;
  message?: string;
};
export type MemberState = { status: string; note: string; at: number; position?: number };
export type PressEntry = { batch: string; batchSize: number; at: number; headline: string };

export type HouseholdState = {
  primitives: Record<string, PrimitiveState>;
  orders: OrderState[];
  cabinet: Record<string, MemberState>;
  meta: Record<string, string>;
  log: { at: number; text: string }[];
  press: PressEntry[];
};

const TTL_SECONDS = 6 * 60 * 60;
const LOG_LENGTH = 40;
const PRESS_LENGTH = 60;

interface Backend {
  hset(key: string, field: string, value: string): Promise<void>;
  hget(key: string, field: string): Promise<string | null>;
  hgetall(key: string): Promise<Record<string, string>>;
  hincrby(key: string, field: string, by: number): Promise<number>;
  lpush(key: string, value: string, keep: number): Promise<void>;
  rpush(key: string, values: string[], keep: number): Promise<void>;
  lrange(key: string): Promise<string[]>;
  del(...keys: string[]): Promise<void>;
  claim(key: string, seconds: number): Promise<boolean>;
  hit(key: string, seconds: number): Promise<number>;
}

class RedisBackend implements Backend {
  constructor(private redis: Redis) {}
  async hset(key: string, field: string, value: string) {
    const p = this.redis.pipeline();
    p.hset(key, { [field]: value });
    p.expire(key, TTL_SECONDS);
    await p.exec();
  }
  async hget(key: string, field: string) {
    return ((await this.redis.hget(key, field)) as string | null) ?? null;
  }
  async hgetall(key: string) {
    const raw = (await this.redis.hgetall(key)) as Record<string, string> | string[] | null;
    if (!Array.isArray(raw)) return raw ?? {};
    const out: Record<string, string> = {};
    for (let i = 0; i < raw.length; i += 2) out[raw[i]] = raw[i + 1];
    return out;
  }
  async hincrby(key: string, field: string, by: number) {
    const p = this.redis.pipeline();
    p.hincrby(key, field, by);
    p.expire(key, TTL_SECONDS);
    const [value] = (await p.exec()) as [number, unknown];
    return value;
  }
  async lpush(key: string, value: string, keep: number) {
    const p = this.redis.pipeline();
    p.lpush(key, value);
    p.ltrim(key, 0, keep - 1);
    p.expire(key, TTL_SECONDS);
    await p.exec();
  }
  async rpush(key: string, values: string[], keep: number) {
    const p = this.redis.pipeline();
    p.rpush(key, ...values);
    p.ltrim(key, -keep, -1);
    p.expire(key, TTL_SECONDS);
    await p.exec();
  }
  async lrange(key: string) {
    return ((await this.redis.lrange(key, 0, -1)) as string[]) ?? [];
  }
  async del(...keys: string[]) {
    await this.redis.del(...keys);
  }
  async claim(key: string, seconds: number) {
    return (await this.redis.set(key, "1", { nx: true, ex: seconds })) === "OK";
  }
  async hit(key: string, seconds: number) {
    const count = await this.redis.incr(key);
    if (count === 1) await this.redis.expire(key, seconds);
    return count;
  }
}

type MemoryData = { hashes: Map<string, Map<string, string>>; lists: Map<string, string[]>; timed: Map<string, { count: number; until: number }> };

class MemoryBackend implements Backend {
  private data: MemoryData;
  constructor() {
    const g = globalThis as unknown as { __situationRoom?: MemoryData };
    g.__situationRoom ??= { hashes: new Map(), lists: new Map(), timed: new Map() };
    g.__situationRoom.timed ??= new Map();
    this.data = g.__situationRoom;
  }
  private hash(key: string) {
    let h = this.data.hashes.get(key);
    if (!h) this.data.hashes.set(key, (h = new Map()));
    return h;
  }
  private list(key: string) {
    let l = this.data.lists.get(key);
    if (!l) this.data.lists.set(key, (l = []));
    return l;
  }
  async hset(key: string, field: string, value: string) {
    this.hash(key).set(field, value);
  }
  async hget(key: string, field: string) {
    return this.hash(key).get(field) ?? null;
  }
  async hgetall(key: string) {
    return Object.fromEntries(this.hash(key));
  }
  async hincrby(key: string, field: string, by: number) {
    const next = Number(this.hash(key).get(field) ?? 0) + by;
    this.hash(key).set(field, String(next));
    return next;
  }
  async lpush(key: string, value: string, keep: number) {
    const l = this.list(key);
    l.unshift(value);
    l.splice(keep);
  }
  async rpush(key: string, values: string[], keep: number) {
    const l = this.list(key);
    l.push(...values);
    if (l.length > keep) l.splice(0, l.length - keep);
  }
  async lrange(key: string) {
    return [...this.list(key)];
  }
  async del(...keys: string[]) {
    for (const k of keys) {
      this.data.hashes.delete(k);
      this.data.lists.delete(k);
    }
  }
  private timed(key: string, seconds: number) {
    const entry = this.data.timed.get(key);
    if (entry && entry.until > Date.now()) return entry;
    const fresh = { count: 0, until: Date.now() + seconds * 1000 };
    this.data.timed.set(key, fresh);
    return fresh;
  }
  async claim(key: string, seconds: number) {
    return ++this.timed(key, seconds).count === 1;
  }
  async hit(key: string, seconds: number) {
    return ++this.timed(key, seconds).count;
  }
}

const backend: Backend = redis ? new RedisBackend(redis) : new MemoryBackend();
export const storeKind = backend instanceof RedisBackend ? "upstash-redis" : "in-memory";

const k = (householdId: string, part: string) => `aotu:${householdId}:${part}`;
const parse = <T>(raw: unknown): T | null =>
  raw == null ? null : typeof raw === "string" ? (JSON.parse(raw) as T) : (raw as T);

export const guard = {
  claim: (key: string, seconds: number) => backend.claim(`aotu:lock:${key}`, seconds),
  hit: (key: string, seconds: number) => backend.hit(`aotu:rate:${key}`, seconds),
};

export const store = {
  async setPrimitive(householdId: string, n: number, status: Status, note: string) {
    const value: PrimitiveState = { status, note, at: Date.now() };
    await backend.hset(k(householdId, "primitives"), String(n), JSON.stringify(value));
    ping(householdId);
  },

  async setOrder(householdId: string, orderId: string, patch: Partial<OrderState>) {
    const key = k(householdId, "orders");
    const current = parse<OrderState>(await backend.hget(key, orderId));
    const next: OrderState = {
      orderId,
      status: "queued",
      note: "",
      requestedAt: Date.now(),
      ...current,
      ...patch,
      updatedAt: Date.now(),
    };
    await backend.hset(key, orderId, JSON.stringify(next));
    ping(householdId);
  },

  async setMember(householdId: string, memberId: string, patch: Partial<MemberState>) {
    const key = k(householdId, "cabinet");
    const current = parse<MemberState>(await backend.hget(key, memberId));
    const next: MemberState = { status: "asleep", note: "", ...current, ...patch, at: Date.now() };
    await backend.hset(key, memberId, JSON.stringify(next));
    ping(householdId);
  },

  async setMeta(householdId: string, field: string, value: string) {
    await backend.hset(k(householdId, "meta"), field, value);
    ping(householdId);
  },

  async bumpMeta(householdId: string, field: string, by = 1) {
    const value = await backend.hincrby(k(householdId, "meta"), field, by);
    ping(householdId);
    return value;
  },

  async log(householdId: string, text: string) {
    await backend.lpush(k(householdId, "log"), JSON.stringify({ at: Date.now(), text }), LOG_LENGTH);
    ping(householdId);
  },

  async appendPress(householdId: string, entries: PressEntry[]) {
    await backend.rpush(k(householdId, "press"), entries.map((e) => JSON.stringify(e)), PRESS_LENGTH);
    ping(householdId);
  },

  async startNewRun(householdId: string, orderId: string) {
    await backend.del(k(householdId, "primitives"), k(householdId, "cabinet"));
    await backend.hset(k(householdId, "meta"), "currentOrderId", orderId);
  },

  async read(householdId: string): Promise<HouseholdState> {
    const [primitives, orders, cabinet, meta, log, press] = await Promise.all([
      backend.hgetall(k(householdId, "primitives")),
      backend.hgetall(k(householdId, "orders")),
      backend.hgetall(k(householdId, "cabinet")),
      backend.hgetall(k(householdId, "meta")),
      backend.lrange(k(householdId, "log")),
      backend.lrange(k(householdId, "press")),
    ]);
    const mapValues = <T>(rec: Record<string, string>) =>
      Object.fromEntries(Object.entries(rec).map(([key, v]) => [key, parse<T>(v) as T]));
    return {
      primitives: mapValues<PrimitiveState>(primitives),
      orders: Object.values(orders)
        .map((v) => parse<OrderState>(v) as OrderState)
        .sort((a, b) => a.requestedAt - b.requestedAt),
      cabinet: mapValues<MemberState>(cabinet),
      meta,
      log: log.map((v) => parse<{ at: number; text: string }>(v) as { at: number; text: string }),
      press: press.map((v) => parse<PressEntry>(v) as PressEntry),
    };
  },
};
