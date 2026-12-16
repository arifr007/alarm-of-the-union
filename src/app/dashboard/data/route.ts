import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, validSession } from "@/lib/admin";
import { automationStatus, setAutomation } from "@/lib/automation";
import { RANGES, SOURCES, report, type Range, type Source } from "@/lib/dashboard";

export const dynamic = "force-dynamic";

const headers = { "cache-control": "private, no-store" };
const signedOut = () => NextResponse.json({ error: "Your session ended. Sign in again." }, { status: 401, headers });
const isSignedIn = async () => validSession((await cookies()).get(SESSION_COOKIE)?.value);

export async function GET(request: Request) {
  if (!(await isSignedIn())) return signedOut();
  const params = new URL(request.url).searchParams;
  const asked = params.get("range") ?? "";
  const range: Range = Object.hasOwn(RANGES, asked) ? (asked as Range) : "24h";
  const from = params.get("source") ?? "";
  const source: Source = Object.hasOwn(SOURCES, from) ? (from as Source) : "all";
  const [data, automation] = await Promise.all([report(range, source), automationStatus()]);
  if (!data) return NextResponse.json({ error: "No metrics yet. Check that DATABASE_URL is set, then use the app once." }, { status: 503, headers });
  return NextResponse.json({ ...data, automation }, { headers });
}

export async function POST(request: Request) {
  if (!(await isSignedIn())) return signedOut();
  const origin = request.headers.get("origin");
  if (origin && origin.replace(/^https?:\/\//, "") !== request.headers.get("host")) return NextResponse.json({ error: "Wrong site." }, { status: 403, headers });
  const body = (await request.json().catch(() => ({}))) as { automation?: unknown };
  if (typeof body.automation !== "boolean") return NextResponse.json({ error: "Say on or off." }, { status: 400, headers });
  return NextResponse.json(await setAutomation(body.automation), { headers });
}
