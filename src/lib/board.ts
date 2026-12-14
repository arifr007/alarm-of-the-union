import { PRIMITIVES } from "@/lib/primitives";
import { type Status, store } from "@/lib/store";

export async function mark(householdId: string, n: number, status: Status, note: string) {
  await store.setPrimitive(householdId, n, status, note);
  await store.log(householdId, `Primitive ${n} (${PRIMITIVES[n - 1].name}): ${note}`);
}
