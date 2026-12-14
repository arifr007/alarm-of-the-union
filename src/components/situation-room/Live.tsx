"use client";

import { useEffect } from "react";
import { useRealtime } from "inngest/react";
import { liveToken } from "@/app/actions";

export default function Live({ onTick, onLive }: { onTick: () => Promise<void>; onLive: (live: boolean) => void }) {
  const { connectionStatus, messages } = useRealtime({ token: liveToken, historyLimit: 1, autoCloseOnTerminal: false, validate: false });
  const last = messages.last;
  useEffect(() => {
    onLive(connectionStatus === "open");
  }, [connectionStatus, onLive]);
  useEffect(() => {
    if (last) onTick().catch(() => {});
  }, [last, onTick]);
  return null;
}
