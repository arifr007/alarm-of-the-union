# Events

Defined in `src/inngest/events.ts`. Every event carries `householdId`.

| Event | Data | Sent by | Starts |
| --- | --- | --- | --- |
| `alarm.requested` | `orderId`, `chaos` | Sign Executive Order | `executive-order` |
| `order.signed` | `orderId` | Sign | resumes the order |
| `order.vetoed` | `orderId` | Veto | resumes the order |
| `day-off.declared` | | Snow Day | cancels the order |
| `snooze.pressed` | | Snooze | `count-the-snooze` |
| `member.wake` | `orderId`, `memberId`, `position` | the order's fan-out | `wake-member` |
| `member.got-up` | `orderId`, `memberId` | Got up | resolves the scorer |
| `press.log` | `headline` | wake-ups and snoozes | `write-press-log` |
| `inngest/function.cancelled` | | Inngest | `record-snow-day` |
