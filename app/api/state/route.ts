import { NextResponse } from "next/server";
import { ALARM_DELAY_SECONDS, APPROVAL_TIMEOUT, REACTION_TIMEOUT } from "../../../lib/config";
import { store, storeKind } from "../../../lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const householdId = new URL(request.url).searchParams.get("householdId") ?? "";
  if (!/^[A-Za-z0-9-]{4,40}$/.test(householdId)) {
    return NextResponse.json({ error: "Unknown household." }, { status: 400 });
  }
  const state = await store.read(householdId);
  return NextResponse.json({
    ...state,
    settings: { APPROVAL_TIMEOUT, ALARM_DELAY_SECONDS, REACTION_TIMEOUT, store: storeKind },
  });
}
