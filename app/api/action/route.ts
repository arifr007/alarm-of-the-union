import { NextResponse } from "next/server";
import { memberById } from "../../../lib/cabinet";
import { store } from "../../../lib/store";
import { inngest } from "../../../inngest/client";
import {
  alarmRequested,
  dayOffDeclared,
  memberGotUp,
  orderSigned,
  orderVetoed,
  pressLog,
  snoozePressed,
} from "../../../inngest/events";

const OPEN_STATUSES = ["queued", "running", "awaiting-signature", "sleeping", "ringing"];
const ID = /^[A-Za-z0-9-]{4,40}$/;
const STALE_AFTER_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");
  const householdId = String(body.householdId ?? "");
  const orderId = String(body.orderId ?? "");
  if (!ID.test(householdId)) return bad("Unknown household.");

  switch (action) {
    case "sign-executive-order": {
      const { orders } = await store.read(householdId);
      const open = orders.filter(
        (o) => OPEN_STATUSES.includes(o.status) && Date.now() - o.updatedAt < STALE_AFTER_MS,
      );
      if (open.length > 0) {
        return bad(`Executive Order ${open[0].orderId} is still in progress. Sign it, veto it, or declare a Snow Day first.`);
      }
      const newOrderId = `EO-${Math.floor(1000 + Math.random() * 9000)}`;
      await store.setOrder(householdId, newOrderId, {
        status: "queued",
        note: "Sent to the Oval Office.",
        requestedAt: Date.now(),
      });
      await store.log(householdId, `Executive Order ${newOrderId} requested${body.chaos ? " (Chaos mode on)" : ""}.`);
      await inngest.send(alarmRequested.create({ householdId, orderId: newOrderId, chaos: Boolean(body.chaos) }));
      return NextResponse.json({ ok: true, orderId: newOrderId });
    }
    case "sign":
    case "veto": {
      if (!ID.test(orderId)) return bad("Which order?");
      const event = action === "sign" ? orderSigned : orderVetoed;
      await store.log(householdId, `The First Lady pressed ${action === "sign" ? "Sign" : "Veto"} on ${orderId}.`);
      await inngest.send(event.create({ householdId, orderId }));
      return NextResponse.json({ ok: true });
    }
    case "snow-day": {
      await store.log(householdId, "A Snow Day was declared!");
      await inngest.send(dayOffDeclared.create({ householdId }));
      return NextResponse.json({ ok: true });
    }
    case "snooze": {
      await store.bumpMeta(householdId, "pendingTaps");
      await store.bumpMeta(householdId, "snoozeTaps");
      await inngest.send(snoozePressed.create({ householdId }));
      return NextResponse.json({ ok: true });
    }
    case "got-up": {
      const member = memberById(String(body.memberId ?? ""));
      if (!member || !ID.test(orderId)) return bad("Who got up?");
      await store.setMember(householdId, member.id, { status: "up", note: "Out of bed. Confirmed." });
      await inngest.send([
        memberGotUp.create({ householdId, orderId, memberId: member.id }),
        pressLog.create({ householdId, headline: `${member.name} is out of bed.` }),
      ]);
      return NextResponse.json({ ok: true });
    }
    default:
      return bad("Unknown action.");
  }
}

function bad(error: string) {
  return NextResponse.json({ ok: false, error }, { status: 400 });
}
