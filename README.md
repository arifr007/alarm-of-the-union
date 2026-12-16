<div align="center">

# The Alarm of the Union

**One wake-up alarm. A whole government. All twelve Inngest primitives.**

[![CI](https://github.com/arifr007/alarm-of-the-union/actions/workflows/ci.yml/badge.svg)](https://github.com/arifr007/alarm-of-the-union/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/arifr007/alarm-of-the-union)](LICENSE)
[![Live demo](https://img.shields.io/website?url=https%3A%2F%2Falarm-of-the-union.vercel.app&label=demo&up_message=live)](https://alarm-of-the-union.vercel.app)
[![Deployed on Vercel](https://img.shields.io/badge/deployed%20on-Vercel-000000?logo=vercel)](https://alarm-of-the-union.vercel.app)
[![Dependabot](https://img.shields.io/badge/dependabot-enabled-025E8C?logo=dependabot)](.github/dependabot.yml)

[![Next.js](https://img.shields.io/github/package-json/dependency-version/arifr007/alarm-of-the-union/next?logo=next.js&label=Next.js&color=000000)](https://nextjs.org)
[![React](https://img.shields.io/github/package-json/dependency-version/arifr007/alarm-of-the-union/react?logo=react&label=React&color=149eca)](https://react.dev)
[![TypeScript](https://img.shields.io/github/package-json/dependency-version/arifr007/alarm-of-the-union/dev/typescript?logo=typescript&label=TypeScript&color=3178c6)](https://www.typescriptlang.org)
[![Inngest](https://img.shields.io/github/package-json/dependency-version/arifr007/alarm-of-the-union/inngest?label=Inngest&color=6366f1)](https://www.inngest.com)
[![Node](https://img.shields.io/github/package-json/engines/node/arifr007/alarm-of-the-union?logo=node.js&label=node&color=5fa04e)](.nvmrc)
[![Tested with Vitest](https://img.shields.io/badge/tested%20with-Vitest-6e9f18?logo=vitest)](tests)
[![Docs: VitePress](https://img.shields.io/badge/docs-VitePress-646cff?logo=vitepress)](docs)

[Live demo](https://alarm-of-the-union.vercel.app) · [Documentation](docs) · [Report a bug](https://github.com/arifr007/alarm-of-the-union/issues)

</div>

An entry for Inngest's **12 Days of [weird] Workflows** build-a-thon.

## Pitch

Most alarm clocks ring. Ours governs. Pressing "Sign Executive Order 0630" starts a twelve-primitive
constitutional process for one tiny job: waking a household at 6:30 a.m. Durable steps check the
calendar and the weather. Nothing rings until the First Lady signs, a veto stops everything, and
silence counts as a veto. The signed order sleeps until morning and a Snow Day cancels it mid-nap.
Then the cabinet wakes one bedroom at a time, kids first and Dad dead last, through a throttled
speaker that politely honors "429, busy". Snooze mashing is debounced into one snooze, every wake-up
goes to a batched press briefing, and an A/B test asks the only question that matters: does
"Gentle Morning Show" or "Drill Sergeant" actually get Dad out of bed?

## Features

- **All twelve primitives**, each doing a real job: steps, fail fast, invoke, wait for event, sleep and cancel, concurrency, throttling, debounce, fan-out, priority, batching and agent evals.
- **Private households.** Each browser gets its own household behind an httpOnly cookie.
- **Live updates** through Inngest Realtime, with a slow poll as a fallback.
- **A guided stage card** that always says what to press next, plus sound effects you can mute.
- **Safe by default:** same-origin checks, rate limits, a one-order lock, strict headers and server-side validation.
- **Optional observability:** Neon metrics, Sentry, Google Analytics and a password-protected power dashboard.
- **Background automation:** a scheduled function plays simulated households like a visitor, labeled as automation on the dashboard.

## Try it in under two minutes

1. Press **Sign Executive Order 0630**.
2. Press **Sign** as the First Lady.
3. Wait 30 seconds, mash **Snooze**, or press **Snow Day** to cancel.
4. Press **Dad got up** once Dad is awake.

Tick **Chaos mode** first to watch a step retry and a `RetryAfterError`.

## The twelve primitives

| # | Primitive | Job in the story | Source |
| --- | --- | --- | --- |
| 1 | Durable steps | Calendar, weather, drafting and filing are each a step. Chaos mode fails the weather once. | [executive-order.ts](src/inngest/functions/executive-order.ts#L37) |
| 2 | Fail fast | A veto throws `NonRetriableError`. A 429 becomes `RetryAfterError`. | [executive-order.ts](src/inngest/functions/executive-order.ts#L90), [ring-speaker.ts](src/inngest/functions/ring-speaker.ts#L29) |
| 3 | Invoke | The speechwriter and speaker are separate functions with their own retries. | [executive-order.ts](src/inngest/functions/executive-order.ts#L59) |
| 4 | Wait for event | The order waits for a signature or a veto. Silence is a veto. | [executive-order.ts](src/inngest/functions/executive-order.ts#L74) |
| 5 | Sleep and cancel | Sleeps until 6:30 a.m. A Snow Day cancels it. | [executive-order.ts](src/inngest/functions/executive-order.ts#L103) |
| 6 | Concurrency keys | One lane per household, one bedroom at a time. | [wake-member.ts](src/inngest/functions/wake-member.ts#L14) |
| 7 | Throttling | 4 speaker calls per 10 seconds per household. | [ring-speaker.ts](src/inngest/functions/ring-speaker.ts#L14) |
| 8 | Debounce | Snooze taps within 3 quiet seconds count as one. | [count-the-snooze.ts](src/inngest/functions/count-the-snooze.ts#L10) |
| 9 | Fan-out | One alarm becomes six `member.wake` events. | [executive-order.ts](src/inngest/functions/executive-order.ts#L123) |
| 10 | Priority | Kids first, Dad dead last. | [wake-member.ts](src/inngest/functions/wake-member.ts#L15) |
| 11 | Batching | Press headlines are written five at a time. | [write-press-log.ts](src/inngest/functions/write-press-log.ts#L9) |
| 12 | Agent evals | An A/B test on the wake-up speech, scored when Dad gets up. | [compose-wake-message.ts](src/inngest/functions/compose-wake-message.ts#L20) |

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Inngest 4 · Upstash Redis · Neon Postgres · Sentry · Vercel BotID · Vitest · VitePress

## Getting started

Requires Node.js 20.9 or newer. No keys are needed locally.

```sh
npm install
npm run dev          # http://localhost:3000
npm run inngest:dev  # Inngest Dev Server on http://localhost:8288
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Next.js dev server with `INNGEST_DEV=1` |
| `npm run inngest:dev` | Inngest Dev Server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | TypeScript checks |
| `npm test` | Vitest tests |
| `npm run check` | Typecheck, test and build |
| `npm run docs:dev` | Documentation site (run `npm install --prefix docs` first) |

Copy `.env.example` to `.env.local` to change demo timings or turn on metrics. See [Configuration](docs/reference/configuration.md).

## Project structure

```
src/
  app/          pages, API routes and server actions
  components/   Situation Room and dashboard UI
  inngest/      client, events, middleware and one file per function
  lib/          store, config, households, realtime, metrics and helpers
tests/          Vitest tests
docs/           VitePress documentation
.github/        CI and Dependabot
```

## Documentation

The full docs live in [`docs/`](docs) and run with VitePress:

```sh
npm install --prefix docs
npm run docs:dev
```

- [Getting started](docs/guide/getting-started.md)
- [How a run works](docs/guide/how-it-works.md)
- [The twelve primitives](docs/guide/primitives.md)
- [Project structure](docs/guide/architecture.md)
- [Deploy to Vercel](docs/guide/deployment.md)
- [Metrics and dashboard](docs/guide/dashboard.md)
- [Automation](docs/guide/automation.md)
- [Security](docs/guide/security.md)
- [Testing and CI](docs/guide/testing.md)
- [HTTP API](docs/reference/api.md), [Events](docs/reference/events.md), [Configuration](docs/reference/configuration.md)

## Deploy

Import the repo in Vercel, add Upstash Redis from the Marketplace and install the Inngest integration. Details are in [Deploy to Vercel](docs/guide/deployment.md).

## Contributing

Pull requests are welcome. Run `npm run check` before opening one. See [Contributing](docs/contributing.md).

## License

[MIT](LICENSE). Built on the patterns in [inngest/12-days-of-workflows](https://github.com/inngest/12-days-of-workflows). The household, its cabinet and Biscuit the Dog are fictional.
