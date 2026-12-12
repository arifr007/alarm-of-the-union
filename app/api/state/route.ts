import { NextResponse } from "next/server";
import { ALARM_DELAY_SECONDS, APPROVAL_TIMEOUT, REACTION_TIMEOUT } from "../../../lib/config";
import { household } from "../../../lib/household";
import { store, storeKind } from "../../../lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const id = await household();
  const state = await store.read(id);
  return NextResponse.json(
    { ...state, household: id.slice(-4).toUpperCase(), settings: { APPROVAL_TIMEOUT, ALARM_DELAY_SECONDS, REACTION_TIMEOUT, store: storeKind } },
    { headers: { "cache-control": "private, no-store" } },
  );
}
