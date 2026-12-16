import { composeWakeMessage } from "@/inngest/functions/compose-wake-message";
import { countTheSnooze } from "@/inngest/functions/count-the-snooze";
import { executiveOrder } from "@/inngest/functions/executive-order";
import { recordSnowDay } from "@/inngest/functions/record-snow-day";
import { ringSpeaker } from "@/inngest/functions/ring-speaker";
import { scoreDadGotUp } from "@/inngest/functions/score-dad-got-up";
import { simulateHousehold } from "@/inngest/functions/simulate-household";
import { wakeMember } from "@/inngest/functions/wake-member";
import { writePressLog } from "@/inngest/functions/write-press-log";

export const functions = [
  executiveOrder,
  composeWakeMessage,
  scoreDadGotUp,
  ringSpeaker,
  wakeMember,
  countTheSnooze,
  writePressLog,
  recordSnowDay,
  simulateHousehold,
];
