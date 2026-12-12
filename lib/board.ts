import { type Status, store } from "./store";

export const PRIMITIVE_NAMES: Record<number, string> = {
  1: "Durable steps",
  2: "Fail fast",
  3: "Invoke",
  4: "Wait for event",
  5: "Sleep and cancel",
  6: "Concurrency keys",
  7: "Throttling",
  8: "Debounce",
  9: "Fan-out",
  10: "Priority",
  11: "Batching",
  12: "Agent evals",
};

export async function mark(householdId: string, n: number, status: Status, note: string) {
  await store.setPrimitive(householdId, n, status, note);
  await store.log(householdId, `Primitive ${n} (${PRIMITIVE_NAMES[n]}): ${note}`);
}
