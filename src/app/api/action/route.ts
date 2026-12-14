import { randomBytes } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { ipAddress } from "@vercel/functions";
import { checkBotId } from "botid/server";
import { NextResponse } from "next/server";
import { CABINET, memberById } from "@/lib/cabinet";
import { household } from "@/lib/household";
import { record } from "@/lib/metrics";
import { WAKE_STATUSES, isOpen, isStale } from "@/lib/orders";
import { guard, store } from "@/lib/store";
import { inngest } from "@/inngest/client";
import {
  alarmRequested,
  dayOffDeclared,
  memberGotUp,
  orderSigned,
  orderVetoed,
  pressLog,
  snoozePressed,
} from "@/inngest/events";

const ID = /^[A-Za-z0-9-]{4,40}$/;
const PER_IP = 120;
const PER_HOUSEHOLD = 90;

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

async function tooMany(request: Request, householdId: string) {
  const ip = ipAddress(request) ?? "unknown";
  const [byIp, byHousehold] = await Promise.all([guard.hit(`ip:${ip}`, 60), guard.hit(`hh:${householdId}`, 60)]);
  return byIp > PER_IP || byHousehold > PER_HOUSEHOLD;
}

export async function POST(request: Request) {
  const start = Date.now();
  if (!sameOrigin(request)) return NextResponse.json({ ok: false, error: "This request came from another site." }, { status: 403 });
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
      : (await tooMany(request, householdId))
        ? NextResponse.json({ ok: false, error: "Easy there. Too many taps at once, so wait a few seconds and try again." }, { status: 429 })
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
      if (!(await guard.claim(`order:${householdId}`, 5))) return bad("Your order is already on its way.", 409);
      const { orders } = await store.read(householdId);
      const open = orders.filter((o) => isOpen(o) && !isStale(o));
      if (open.length > 0) {
        return bad(`Executive Order ${open[0].orderId} is still in progress. Sign it, veto it, or declare a Snow Day first.`, 409);
      }
      const newOrderId = `EO-${randomBytes(3).toString("hex").toUpperCase()}`;
      await store.setOrder(householdId, newOrderId, {
        status: "queued",
        note: "Sent to the Oval Office.",
        requestedAt: Date.now(),
      });
      await store.log(householdId, `Executive Order ${newOrderId} requested${body.chaos ? " (Chaos mode on)" : ""}.`);
      await inngest.send(
        alarmRequested.create({ householdId, orderId: newOrderId, chaos: Boolean(body.chaos) }, { id: `${householdId}:${newOrderId}:requested` }),
      );
      return NextResponse.json({ ok: true, orderId: newOrderId });
    }
    case "sign":
    case "veto": {
      if (!ID.test(orderId)) return bad("Which order?");
      const { orders } = await store.read(householdId);
      const order = orders.find((o) => o.orderId === orderId);
      if (order?.status !== "awaiting-signature") return bad("That order isn't waiting for a signature anymore.", 409);
      const event = action === "sign" ? orderSigned : orderVetoed;
      await store.log(householdId, `The First Lady pressed ${action === "sign" ? "Sign" : "Veto"} on ${orderId}.`);
      await inngest.send(event.create({ householdId, orderId }, { id: `${householdId}:${orderId}:decision` }));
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
      const { orders, cabinet, meta } = await store.read(householdId);
      const order = orders.find((o) => o.orderId === orderId);
      if (meta.currentOrderId !== orderId || !order || !WAKE_STATUSES.includes(order.status)) return bad("That order isn't waking anyone right now.", 409);
      if (cabinet[member.id]?.status !== "awake") return bad(`${member.name} isn't awake yet.`, 409);
      await store.setMember(householdId, member.id, { status: "up", note: "Out of bed. Confirmed." });
      if (member.id === "dad") {
        for (const other of CABINET) {
          if (other.id !== "dad" && cabinet[other.id]?.status === "awake") {
            await store.setMember(householdId, other.id, { status: "up", note: "Out of bed with the rest of the house." });
          }
        }
        await store.setOrder(householdId, orderId, { status: "done", note: "Dad is out of bed. The whole household is up." });
      }
      await inngest.send([
        memberGotUp.create({ householdId, orderId, memberId: member.id }, { id: `${householdId}:${orderId}:${member.id}:up` }),
        pressLog.create({ householdId, headline: `${member.name} is out of bed.` }),
      ]);
      return NextResponse.json({ ok: true });
    }
    default:
      return bad("Unknown action.");
  }
}

function bad(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}
