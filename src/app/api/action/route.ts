import * as Sentry from "@sentry/nextjs";
import { ipAddress } from "@vercel/functions";
import { checkBotId } from "botid/server";
import { NextResponse } from "next/server";
import { ID, act } from "@/lib/actions";
import { household } from "@/lib/household";
import { record } from "@/lib/metrics";
import { guard } from "@/lib/store";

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
        : await act(action, householdId, orderId, body).then((o) => NextResponse.json(o.body, { status: o.status }));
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
