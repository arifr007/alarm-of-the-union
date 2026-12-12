import { NextResponse } from "next/server";
import { ALARM_DELAY_SECONDS, APPROVAL_TIMEOUT, REACTION_TIMEOUT } from "../../../lib/config";
import { household } from "../../../lib/household";
import { store, storeKind } from "../../../lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const state = await store.read(await household());
  return NextResponse.json(
    { ...state, settings: { APPROVAL_TIMEOUT, ALARM_DELAY_SECONDS, REACTION_TIMEOUT, store: storeKind } },
    { headers: { "cache-control": "private, no-store" } },
  );
}
