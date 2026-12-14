# The twelve primitives

Each card in the Situation Room lights up when its primitive does its job.

| # | Primitive | Job in the story | Source |
| --- | --- | --- | --- |
| 1 | Durable steps (`step.run`) | Calendar, weather, drafting and filing are each their own step. Chaos mode fails the weather once, so only that step retries. | [executive-order.ts](https://github.com/arifr007/alarm-of-the-union/blob/main/src/inngest/functions/executive-order.ts#L37) |
| 2 | Fail fast | A veto throws `NonRetriableError`. The Speaker Gateway's "429, busy" becomes a `RetryAfterError` with a 3 second delay. | [executive-order.ts](https://github.com/arifr007/alarm-of-the-union/blob/main/src/inngest/functions/executive-order.ts#L90), [ring-speaker.ts](https://github.com/arifr007/alarm-of-the-union/blob/main/src/inngest/functions/ring-speaker.ts#L29) |
| 3 | Invoke | The order invokes `compose-wake-message` and `ring-speaker`, so the flaky parts retry on their own. | [executive-order.ts](https://github.com/arifr007/alarm-of-the-union/blob/main/src/inngest/functions/executive-order.ts#L59) |
| 4 | Wait for event | The order waits for `order.signed` or `order.vetoed`, matched on order and household. No answer means vetoed by silence. | [executive-order.ts](https://github.com/arifr007/alarm-of-the-union/blob/main/src/inngest/functions/executive-order.ts#L74) |
| 5 | Sleep and cancel | The signed order sleeps until 6:30 a.m. (30 s in the demo). `day-off.declared` cancels it. | [executive-order.ts](https://github.com/arifr007/alarm-of-the-union/blob/main/src/inngest/functions/executive-order.ts#L103) |
| 6 | Concurrency keys | One lane per household: one bedroom alarm at a time, and no household waits on another. | [wake-member.ts](https://github.com/arifr007/alarm-of-the-union/blob/main/src/inngest/functions/wake-member.ts#L14) |
| 7 | Throttling | `ring-speaker` allows 4 calls per 10 seconds per household. Extra calls wait instead of failing. | [ring-speaker.ts](https://github.com/arifr007/alarm-of-the-union/blob/main/src/inngest/functions/ring-speaker.ts#L14) |
| 8 | Debounce | Snooze taps within 3 quiet seconds count as one snooze. | [count-the-snooze.ts](https://github.com/arifr007/alarm-of-the-union/blob/main/src/inngest/functions/count-the-snooze.ts#L10) |
| 9 | Fan-out | One alarm becomes six `member.wake` events. | [executive-order.ts](https://github.com/arifr007/alarm-of-the-union/blob/main/src/inngest/functions/executive-order.ts#L123) |
| 10 | Priority | Kids first, then the dog, Grandma and Mom. Dad goes dead last. | [wake-member.ts](https://github.com/arifr007/alarm-of-the-union/blob/main/src/inngest/functions/wake-member.ts#L15) |
| 11 | Batching | Wake-ups and snoozes become `press.log` events, written five at a time. | [write-press-log.ts](https://github.com/arifr007/alarm-of-the-union/blob/main/src/inngest/functions/write-press-log.ts#L9) |
| 12 | Agent evals | An experiment compares "Gentle Morning Show" with "Drill Sergeant", and a deferred scorer waits for Dad to get up. | [compose-wake-message.ts](https://github.com/arifr007/alarm-of-the-union/blob/main/src/inngest/functions/compose-wake-message.ts#L20), [score-dad-got-up.ts](https://github.com/arifr007/alarm-of-the-union/blob/main/src/inngest/functions/score-dad-got-up.ts#L11) |

## Primitive 12 lives in Inngest Cloud

The Dev Server runs the experiment and the scorer but does not show experiments or scores. In Inngest Cloud, open the `compose-wake-message` function's experiments to compare the variants on `fits-on-a-cereal-box` (scored right away) and `dad-got-up` (scored when Dad gets up, or `false` after `REACTION_TIMEOUT`).

## When a run skips one

Primitive 8 only lights up when someone presses Snooze while the alarm sleeps. If nobody does, the finished run marks it as skipped and explains how to try it, so the run reads "11 of 12 done, 1 skipped" with a full progress bar.
