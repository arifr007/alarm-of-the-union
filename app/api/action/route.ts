import * as Sentry from "@sentry/nextjs";
import { checkBotId } from "botid/server";
import { NextResponse } from "next/server";
import { memberById } from "../../../lib/cabinet";
import { household } from "../../../lib/household";
import { record } from "../../../lib/metrics";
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

const OPEN_STATUSES = ["queued", "running", "awaiting-signature", "sleeping", "ringing", "waking"];
const ID = /^[A-Za-z0-9-]{4,40}$/;
const STALE_AFTER_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  const start = Date.now();
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");
  const householdId = await household(action === "new-household");
  const orderId = String(body.orderId ?? "");
  const verdict = process.env.BOTID === "off" ? null : await checkBotId().catch(() => null);
  const bot = Boolean(verdict?.isBot && !verdict.isVerifiedBot);

  let response: Response;
  try {
    response = bot
      ? NextResponse.json({ ok: false, error: "The Secret Service stopped this request. Bots can't sign Executive Orders." }, { status: 403 })
      : await handle(action, householdId, orderId, body);
  } catch (error) {
    Sentry.captureException(error, { tags: { action } });
    response = NextResponse.json({ ok: false, error: "Something went wrong in the West Wing. Try again." }, { status: 500 });
  }

  record({
    kind: "request",
    name: action || "unknown",
    status: String(response.status),
    durationMs: Date.now() - start,
    householdId,
    orderId: ID.test(orderId) ? orderId : undefined,
    service: "api/action",
    detail: { memberId: action === "got-up" ? String(body.memberId ?? "") : undefined, bot, verifiedBot: Boolean(verdict?.isVerifiedBot), botCheck: verdict ? (verdict.bypassed ? "bypassed" : "checked") : "unavailable" },
  });
  return response;
}

async function handle(action: string, householdId: string, orderId: string, body: Record<string, unknown>) {
  switch (action) {
    case "new-household":
      return NextResponse.json({ ok: true });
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
      if (member.id === "dad") {
        await store.setOrder(householdId, orderId, { status: "done", note: "Dad is out of bed. The whole household is up." });
      }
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
