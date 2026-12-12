import { composeWakeMessage } from "./compose-wake-message";
import { countTheSnooze } from "./count-the-snooze";
import { executiveOrder } from "./executive-order";
import { recordSnowDay } from "./record-snow-day";
import { ringSpeaker } from "./ring-speaker";
import { scoreDadGotUp } from "./score-dad-got-up";
import { wakeMember } from "./wake-member";
import { writePressLog } from "./write-press-log";

export const functions = [
  executiveOrder,
  composeWakeMessage,
  scoreDadGotUp,
  ringSpeaker,
  wakeMember,
  countTheSnooze,
  writePressLog,
  recordSnowDay,
];
