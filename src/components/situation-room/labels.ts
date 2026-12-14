import type { Phase } from "./phase";

export const STEPS = ["Send the order", "First Lady decides", "Alarm sleeps", "Wake the cabinet"];
export const STEP_OF: Record<Phase, number> = { start: 0, drafting: 1, sign: 1, sent: 1, sleep: 2, wake: 3, done: 4 };
export const PRIMITIVE_LABELS: Record<string, string> = {
  pending: "Not yet",
  running: "Working",
  waiting: "Waiting",
  retrying: "Retrying",
  done: "Done",
  failed: "Stopped",
  cancelled: "Cancelled",
  skipped: "Skipped",
};

export const MEMBER_LABELS: Record<string, string> = {
  asleep: "Asleep",
  queued: "In line",
  waking: "Knocking",
  "speaker-queued": "Waiting for speaker",
  awake: "Awake",
  up: "Out of bed",
  "sleeping-in": "Sleeping in",
};

export const ORDER_LABELS: Record<string, string> = {
  queued: "Waiting for the Secret Service lane",
  running: "In the Oval Office",
  "awaiting-signature": "Awaiting the First Lady's signature",
  sleeping: "Signed and sleeping",
  ringing: "Ringing",
  waking: "Waking the cabinet",
  done: "Done",
  vetoed: "Vetoed",
  "vetoed-by-silence": "Vetoed by silence",
  cancelled: "Snow day",
  failed: "Failed",
};
