# Project structure

```
src/
  app/                      Next.js App Router
    page.tsx, layout.tsx    the Situation Room page
    actions.ts              server action that mints the Realtime token
    api/action/route.ts     buttons ▶ Inngest events
    api/state/route.ts      the household's state for the page
    api/inngest/route.ts    serve() for Inngest
    dashboard/              power dashboard page, sign-in actions and data route
  components/
    situation-room/         the main UI, split into small panels
    dashboard/              dashboard board, tabs, charts and formatters
  inngest/
    client.ts               Inngest client with score and metrics middleware
    events.ts               every event type in one file
    middleware.ts           records runs and steps as metrics
    functions/              one file per Inngest function
  lib/
    store.ts                Upstash Redis or in-memory state, locks and rate limits
    redis.ts                the shared Redis client
    orders.ts               order status helpers
    household.ts            the private household cookie
    realtime.ts             the Realtime channel and ping
    cabinet.ts, primitives.ts, config.ts, fakes.ts
    metrics.ts, dashboard.ts, admin.ts, board.ts, track.ts, sound.ts
  instrumentation.ts        Sentry on the server
  instrumentation-client.ts Sentry in the browser
tests/                      Vitest tests
docs/                       this VitePress site
.github/                    CI and Dependabot
```

## Conventions

- Imports use the `@/` alias for `src/`.
- Pure logic (phases, formatting, order rules) lives outside components so it can be tested.
- One Inngest function per file, exported through `src/inngest/functions/index.ts`.
- The store falls back to memory when no Redis variables are set, so tests and local runs need no services.
