import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, validSession } from "../../../lib/admin";
import { RANGES, report, type Range } from "../../../lib/dashboard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = { "cache-control": "private, no-store" };
  if (!validSession((await cookies()).get(SESSION_COOKIE)?.value)) {
    return NextResponse.json({ error: "Your session ended. Sign in again." }, { status: 401, headers });
  }
  const asked = new URL(request.url).searchParams.get("range") ?? "";
  const range: Range = asked in RANGES ? (asked as Range) : "24h";
  const data = await report(range);
  if (!data) return NextResponse.json({ error: "No metrics yet. Check that DATABASE_URL is set, then use the app once." }, { status: 503, headers });
  return NextResponse.json(data, { headers });
}
