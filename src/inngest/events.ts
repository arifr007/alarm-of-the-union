import { eventType, invoke, staticSchema } from "inngest";

type Household = { householdId: string };
type Order = Household & { orderId: string };

export const alarmRequested = eventType("alarm.requested", {
  schema: staticSchema<Order & { chaos: boolean }>(),
});

export const orderSigned = eventType("order.signed", { schema: staticSchema<Order>() });

export const orderVetoed = eventType("order.vetoed", { schema: staticSchema<Order>() });

export const dayOffDeclared = eventType("day-off.declared", { schema: staticSchema<Household>() });

export const snoozePressed = eventType("snooze.pressed", { schema: staticSchema<Household>() });

export const memberWake = eventType("member.wake", {
  schema: staticSchema<Order & { memberId: string; message: string }>(),
});

export const memberGotUp = eventType("member.got-up", {
  schema: staticSchema<Order & { memberId: string }>(),
});

export const pressLog = eventType("press.log", {
  schema: staticSchema<Household & { headline: string }>(),
});

export const automationVisit = eventType("automation.visit", { schema: staticSchema<{ after: string }>() });

export const functionCancelled = eventType("inngest/function.cancelled", {
  schema: staticSchema<{ function_id: string; run_id: string; event: { data: Order } }>(),
});

export const invokedToCompose = invoke(staticSchema<Order>());

export const invokedToRing = invoke(staticSchema<Household & { room: string; chaos: boolean }>());
