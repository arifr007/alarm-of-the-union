# The Alarm of the Union

> One wake-up alarm at 6:30 a.m. Rung the way a federal government would ring it: with an
> Executive Order, the First Lady's signature, a Secret Service lane, a press briefing, and a cabinet
> woken in strict order of rank. All twelve Inngest primitives, each doing a real job.

An entry for Inngest's **12 Days of [weird] Workflows** build-a-thon.

- **Live demo:** https://alarm-of-the-union.vercel.app
- **Code:** https://github.com/arifr007/alarm-of-the-union
- **Stack:** Next.js (App Router) + TypeScript, the `inngest` v4 SDK served with `inngest/next`, Upstash Redis for the UI's state.

## Pitch

_Paste-ready for the submission form._

Most alarm clocks ring. Ours governs. Pressing "Sign Executive Order 0630" starts a twelve-primitive
constitutional process for one tiny job: waking a household at 6:30 a.m. Durable steps check the
calendar and the weather (and retry only the weather when it fogs up). The speechwriter and the
Speaker Gateway are invoked as separate functions. Nothing rings until the First Lady signs; a veto
is a NonRetriableError, and silence is a veto too. The signed order sleeps until morning and a Snow
Day cancels it mid-nap. Then the alarm fans out to the cabinet, one bedroom at a time per household,
kids first and Dad dead last, through a throttled speaker that politely honors "429, busy". Snooze
mashing is debounced into one snooze ("the filibuster is over"), every wake-up goes to a batched
press briefing, and an A/B test asks the only question that matters: does "Gentle Morning Show" or
"Drill Sergeant" actually get Dad out of bed?

It's weird because a toaster-level task gets a whole government. It works because each piece of
that government is a real Inngest primitive solving a real workflow problem: retries, human
approval, scheduling, cancellation, fairness, rate limits, ordering, batching, and measuring what
works. Silly, kind, and no real politicians were involved.

## Try it in under two minutes

The **Your move** bar at the top always says what to press next.

1. Press **Sign Executive Order 0630**.
2. Press **Sign** in the First Lady panel (you play Mom).
3. Wait 30 seconds while the order sleeps, or press **Declare a Snow Day** to cancel it.
4. Watch the cabinet wake up in order of rank, then press **Got up** next to Dad.

Optional: tick **Chaos mode** before step 1 to watch a single step retry and a `RetryAfterError`.
Mash **Snooze** any time to see debouncing, and press **Veto** instead of Sign to see fail-fast.
Each browser gets its own private household. The server issues a random id in an httpOnly cookie, so it never shows in the page or the URL and nobody else can read or drive it.
**Start a fresh household** at the bottom of the page gives you a clean one.

## The twelve primitives

| # | Primitive | Job in the story | Where |
|---|---|---|---|
| 1 | Durable steps (`step.run`) | Calendar, weather, drafting, filing, setting the alarm: each its own step. Chaos mode makes the fake weather service fail once, so only that step retries. | [`executive-order.ts#L34`](inngest/functions/executive-order.ts#L34) |
| 2 | Fail fast (`NonRetriableError`, `RetryAfterError`) | A veto throws `NonRetriableError` and the run stops for good. The Speaker Gateway's "429, busy" becomes `RetryAfterError` with its 3-second delay. | [`executive-order.ts#L87`](inngest/functions/executive-order.ts#L87), [`ring-speaker.ts#L23`](inngest/functions/ring-speaker.ts#L23) |
| 3 | Invoke (`step.invoke`) | The main run invokes `compose-wake-message` (the "AI" speechwriter) and `ring-speaker`, so the flaky parts have their own retries. | [`executive-order.ts#L56`](inngest/functions/executive-order.ts#L56), [`#L107`](inngest/functions/executive-order.ts#L107) |
| 4 | Wait for event (`step.waitForEvent`) | The order pauses for `order.signed` or `order.vetoed`, matched on `orderId`. No answer in time: "vetoed by silence". | [`executive-order.ts#L71`](inngest/functions/executive-order.ts#L71) |
| 5 | Sleep and cancel (`step.sleepUntil` + `cancelOn`) | After signing, the order sleeps until 6:30 a.m. (demo: 30 s). `day-off.declared` ("Snow day!") cancels it. | [`executive-order.ts#L100`](inngest/functions/executive-order.ts#L100), [`#L18`](inngest/functions/executive-order.ts#L18) |
| 6 | Concurrency keys | Keyed on `event.data.householdId` with a limit of 1: each household gets its own Secret Service lane, one bedroom alarm at a time, and no household waits on another. | [`wake-member.ts#L13`](inngest/functions/wake-member.ts#L13), [`executive-order.ts#L17`](inngest/functions/executive-order.ts#L17) |
| 7 | Throttling | `ring-speaker` is throttled to 4 calls per 10 seconds per household. Extra calls wait in line instead of failing. | [`ring-speaker.ts#L13`](inngest/functions/ring-speaker.ts#L13) |
| 8 | Debounce | Ten frantic Snooze taps within 3 quiet seconds count as one snooze. Keyed on `householdId`. | [`count-the-snooze.ts#L10`](inngest/functions/count-the-snooze.ts#L10) |
| 9 | Fan-out (`step.sendEvent`) | One alarm becomes six `member.wake` events, each handled by its own `wake-member` run. | [`executive-order.ts#L120`](inngest/functions/executive-order.ts#L120) |
| 10 | Priority | `wake-member` uses a `priority` expression plus the lane above: Kid 1, Kid 2, the dog, Grandma, Mom, then Dad dead last. | [`wake-member.ts#L14`](inngest/functions/wake-member.ts#L14) |
| 11 | Batching (`batchEvents`) | Every wake-up and snooze emits `press.log`. `write-press-log` batches them per household and publishes each batch with one database write. | [`write-press-log.ts#L9`](inngest/functions/write-press-log.ts#L9) |
| 12 | Agent evals (experiments and scores) | `compose-wake-message` A/B tests "Gentle Morning Show" vs. "Drill Sergeant", scores the speech right away, and defers a scorer that waits for Dad's `member.got-up`. **Results are visible only in Inngest Cloud.** | [`compose-wake-message.ts#L19`](inngest/functions/compose-wake-message.ts#L19), [`score-dad-got-up.ts#L10`](inngest/functions/score-dad-got-up.ts#L10) |

Every card in the Situation Room ("Primitive 4: Wait for event") lights up when its primitive does
its job, with a one-line explanation.

### Primitive 12 lives in Inngest Cloud

The Dev Server runs the experiment and the scorer, but it doesn't show experiments or scores. In
Inngest Cloud, open the `compose-wake-message` function's experiments to compare the two variants
on `fits-on-a-cereal-box` (scored immediately) and `dad-got-up` (scored when Dad gets up, or `false`
after `REACTION_TIMEOUT`). The scorer starts its reaction window when Dad is woken, not when the
speech is written, so a slow signature doesn't count against the message.

## How it fits together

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

```
app/
  page.tsx, SituationRoom.tsx     the single-page UI (polls /api/state every 1.5 s)
  api/inngest/route.ts            serve() from inngest/next
  api/action/route.ts             buttons ▶ Inngest events
  api/state/route.ts              household state for the UI
inngest/
  client.ts                       Inngest client with scoreMiddleware()
  events.ts                       every event type, in one file
  functions/                      one file per Inngest function
lib/
  fakes.ts                        fake calendar, weather, speechwriter, Speaker Gateway
  store.ts                        Upstash Redis, or in-memory when running locally
  config.ts                       demo-mode settings
  cabinet.ts                      the household and its ranks
scripts/smoke/                    end-to-end checks against a local Dev Server
```

The fake services need no API keys. They fail only when Chaos mode asks them to.

## Demo mode

Judges can't wait until 6:30 a.m. or 48 hours, so every slow part has an env var with a demo default.

| Variable | Demo (default) | Real life | What it controls |
|---|---|---|---|
| `APPROVAL_TIMEOUT` | `2m` | `48h` | How long the First Lady has to sign before it's "vetoed by silence". |
| `ALARM_DELAY_SECONDS` | `30` | `real` | Seconds from signature to alarm. `real` sleeps until tomorrow at 6:30 a.m. in `ALARM_TIME_ZONE`. |
| `ALARM_TIME_ZONE` | `America/New_York` | your zone | Only used when `ALARM_DELAY_SECONDS=real`. |
| `REACTION_TIMEOUT` | `2m` | `2h` | How long the scorer waits for Dad to get up after he is woken. |

## Run it locally

Requires Node 20 or newer.

```sh
npm install
npm run dev            # Next.js on http://localhost:3000 with INNGEST_DEV=1
npm run inngest:dev    # Inngest Dev Server on http://localhost:8288, pointed at /api/inngest
```

Open http://localhost:3000. With no Redis variables set, state lives in memory in the `next dev`
process. Smoke tests (with both servers running):

```sh
npm run smoke          # the full happy path, about 45 seconds
npm run smoke:all      # chaos, veto, snow day, snooze and silence (silence takes 2 minutes)
```

## Deploy

1. Push this repo to GitHub and import it in Vercel (framework: Next.js, no build settings to change).
2. State store: add **Upstash Redis** from the Vercel Marketplace (free plan) and connect it to the
   project. It sets `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or set `UPSTASH_REDIS_REST_URL` /
   `UPSTASH_REDIS_REST_TOKEN` yourself).
3. Inngest: install the **Inngest** Vercel integration (it sets `INNGEST_EVENT_KEY` and
   `INNGEST_SIGNING_KEY` and syncs the app on each deploy), or set both keys from the Inngest
   dashboard and sync `https://<your-app>.vercel.app/api/inngest` by hand.
4. Optionally set the demo-mode variables above, and the metrics variables below. Redeploy.

On the free Inngest plan, a function's batch size can be at most 5, which is why `write-press-log`
batches up to 5 headlines at a time.

Why Upstash Redis: the UI polls state that Inngest functions write from many short serverless
invocations, so it needs storage outside the function. Upstash has a free tier, a REST API that
works from Vercel functions, and Vercel's own KV now runs on it. Every key expires after six hours.

## Metrics, errors, analytics and bot protection

Each one switches on when its variable is set and stays off otherwise. None of them can break the
demo: metric writes run after the response with `waitUntil` and swallow their own errors.

| Service | Variable | What it does |
|---|---|---|
| Neon Postgres | `DATABASE_URL` (or `POSTGRES_URL`) | Writes every run, step, fake-service call and API request to `alarm_metrics`. |
| Sentry | `SENTRY_DSN` | Reports server errors, failed runs (vetoes excluded) and browser errors. |
| Google Analytics | `NEXT_PUBLIC_GA_ID`, either a `G-` measurement ID or a `GTM-` container ID | Page views, plus one event per button press. |
| Vercel BotID | `BOTID=off` to pause it | Checks every press. Bots get a 403 from the Secret Service. |
| Power dashboard | `ADMIN_PASSWORD` | Turns on `/dashboard`, a signed-in view of the metrics. |

The table is created on the first write:

| Column | Example |
|---|---|
| `kind` | `run`, `step`, `service` or `request` |
| `name` | `executive-order`, `executive-order/check-weather`, `speaker-gateway`, `sign` |
| `status` | `completed`, `failed`, `retrying`, `ok`, `error`, `429`, `200`, `403` |
| `duration_ms` | how long it took (a run counts from its triggering event) |
| `household_id`, `order_id`, `run_id`, `attempt` | which demo and which try |
| `service` | the fake service or `api/action` |
| `detail` | JSON extras, such as the error message or the BotID verdict |

```sql
select name, status, count(*), round(avg(duration_ms)) as avg_ms
from alarm_metrics where kind = 'service' group by 1, 2 order by 1, 2;
```

`NEXT_PUBLIC_*` values are baked in at build time, so redeploy after setting them.

### Power dashboard

`/dashboard` shows requests, error rate, function runs, services hit, slowest steps and recent
problems from `alarm_metrics`, for the last hour, day or week. It stays off until you set
`ADMIN_PASSWORD` (12 characters or more) and redeploy. Signing in sets an 8-hour, httpOnly cookie
signed with that password, and five wrong tries lock the visitor's IP out for 15 minutes.
`DASHBOARD_TIME_ZONE` sets the chart's time zone (default `Asia/Jakarta`).

## Staying on the free plan

- No cron jobs and no loops. Every run ends on its own: waits time out (2 minutes) and the scorer
  gives up after at most 15 minutes if Dad is never woken.
- One full demo is about 19 function runs (1 order, 1 speechwriter, 1 scorer, 7 speaker calls,
  6 wake-ups, a few press batches) and roughly 55 steps.
- One open order per household at a time; the UI polls every 1.5 s only while something is
  happening, every 6 s when idle, and not at all in a hidden tab.

## Things we learned (and worked around)

- **Concurrency counts executing steps, not waiting runs.** An order paused on the First Lady's
  signature doesn't hold its slot, so the visible Secret Service lane lives in `wake-member`, where
  every run is busy work. `executive-order` keeps the same key so one household's order steps never
  overlap.
- **Waiting for either of two events.** We race two `waitForEvent` steps. In our Dev Server tests,
  `group.parallel({ mode: "race" })` let the run continue but parked its later steps until the losing
  wait timed out (two minutes), so we set `optimizeParallelism: false` on that function, which makes
  `Promise.race` resolve on the first answer. The SDK logs a deprecation notice for that option.
- **Negative priority delays a run even with no competition**, so Dad gets `0` and everyone else
  gets a head start.
- **Retry timing:** Chaos mode's weather failure uses Inngest's normal retry backoff (about 35 seconds
  in the Dev Server). The Speaker Gateway's 429 retries after exactly 3 seconds, because it says so.
- **Upstash returns hashes as a flat list** when automatic deserialization is off, so
  `lib/store.ts` turns `[field, value, ...]` back into an object.
- **Beta quirk (from the course):** after a deferred score lands, the Dev Server can show the parent
  `compose-wake-message` run as Running even though it finished its work.

## Credits

Built on the patterns in [inngest/12-days-of-workflows](https://github.com/inngest/12-days-of-workflows).
The household, its cabinet and Biscuit the Dog are fictional.
