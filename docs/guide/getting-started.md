# Getting started

## Requirements

- Node.js 20.9 or newer (the repo pins 22 in `.nvmrc`)
- npm

No API keys are needed to run locally. The fake calendar, weather service, speechwriter and Speaker Gateway live in `src/lib/fakes.ts`, and without Redis the state lives in memory.

## Run it

```sh
git clone https://github.com/arifr007/alarm-of-the-union.git
cd alarm-of-the-union
npm install
npm run dev          # Next.js on http://localhost:3000 with INNGEST_DEV=1
npm run inngest:dev  # Inngest Dev Server on http://localhost:8288
```

Open http://localhost:3000 and follow the stage card. It always says what to press next.

## Try a full run

1. Press **Sign Executive Order 0630**.
2. Press **Sign** as the First Lady. Silence for two minutes counts as a veto.
3. The order sleeps for 30 seconds. Mash **Snooze** to light up Debounce, or press **Snow Day** to cancel.
4. The cabinet wakes in order of rank. Press **Dad got up** when Dad is awake.

Tick **Chaos mode** before step 1 to watch a single step retry and a `RetryAfterError`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Next.js dev server with `INNGEST_DEV=1` |
| `npm run inngest:dev` | Inngest Dev Server pointed at `/api/inngest` |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run typecheck` | TypeScript, with unused code reported as errors |
| `npm test` | Unit and route tests with Vitest |
| `npm run check` | Typecheck, test and build in one go |
| `npm run docs:dev` | This documentation site on http://localhost:5173 |
| `npm run docs:build` | Build the documentation site |

Run `npm install --prefix docs` once before the docs scripts.
