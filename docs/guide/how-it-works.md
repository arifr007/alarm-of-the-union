# How a run works

```
alarm.requested ──▶ executive-order
                     ├─ step.run: check-calendar, check-weather, draft, file
                     ├─ step.invoke ──▶ compose-wake-message ── experiment + score ──▶ defer ▶ score-dad-got-up
                     ├─ waitForEvent: order.signed | order.vetoed   (veto ▶ NonRetriableError)
                     ├─ sleepUntil 6:30          (cancelOn: day-off.declared ▶ record-snow-day)
                     ├─ step.invoke ──▶ ring-speaker (throttled, RetryAfterError on 429)
                     └─ sendEvent ×6 member.wake ──▶ wake-member (lane per household + priority)
                                                       ├─ step.invoke ──▶ ring-speaker
                                                       └─ sendEvent press.log ──▶ write-press-log (batched)
snooze.pressed ──▶ count-the-snooze (debounced) ──▶ press.log
```

## From button to function

1. A button in the Situation Room posts to `/api/action`.
2. The route checks the origin, the rate limit and the order's state, then sends an Inngest event with a deterministic id, so a retried request never starts a second run.
3. Inngest functions do the work and write progress to the store (`src/lib/store.ts`).
4. Every write publishes a tiny Inngest Realtime message on the household's private channel. The page hears it and fetches `/api/state`, with a slow poll as a fallback.

## Stages in the UI

| Stage | Order status | What the user does |
| --- | --- | --- |
| Start | none, ended or stale | Press the big red button |
| Drafting | `queued`, `running` | Wait |
| Sign | `awaiting-signature` | Sign or Veto |
| Sleep | `sleeping` | Snooze or Snow Day |
| Wake | `ringing`, `waking` | Press Dad got up once he is awake |
| Done | `done` with Dad up | Run it again |

An open order that has not changed for 15 minutes counts as stale, so a lost run never blocks a household.
