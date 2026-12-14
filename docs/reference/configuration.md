# Configuration

Copy `.env.example` to `.env.local` for local overrides. Everything is optional locally.

## Inngest

| Variable | Purpose |
| --- | --- |
| `INNGEST_EVENT_KEY` | Sends events in production |
| `INNGEST_SIGNING_KEY` | Verifies Inngest's calls to `/api/inngest` |

## State store

| Variable | Purpose |
| --- | --- |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Same, as set by the Vercel Marketplace |

Without either pair, state lives in memory in the Node process.

## Demo mode

| Variable | Demo | Real life | Controls |
| --- | --- | --- | --- |
| `APPROVAL_TIMEOUT` | `2m` | `48h` | Time to sign before "vetoed by silence" |
| `ALARM_DELAY_SECONDS` | `30` | `real` | Seconds from signature to alarm. `real` means tomorrow at 6:30 a.m. |
| `ALARM_TIME_ZONE` | `America/New_York` | your zone | Used when `ALARM_DELAY_SECONDS=real` |
| `REACTION_TIMEOUT` | `2m` | `2h` | How long the scorer waits for Dad |

## Observability and protection

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` or `POSTGRES_URL` | Neon Postgres metrics |
| `SENTRY_DSN` | Sentry errors |
| `NEXT_PUBLIC_GA_ID` | Google Analytics (`G-`) or Tag Manager (`GTM-`) |
| `BOTID` | Set to `off` to pause Vercel BotID |
| `ADMIN_PASSWORD` | Turns on `/dashboard` (12 characters or more) |
| `DASHBOARD_TIME_ZONE` | Dashboard chart time zone |
