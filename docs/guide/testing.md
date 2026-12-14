# Testing and CI

## Tests

Tests live in `tests/` and run with [Vitest](https://vitest.dev):

```sh
npm test            # once
npm run test:watch  # on every change
```

| File | Covers |
| --- | --- |
| `phase.test.ts` | Stage logic, headlines, durations, press batches and tones |
| `orders.test.ts` | Open and stale orders |
| `config.test.ts` | Alarm timing |
| `format.test.ts` | Dashboard number formatting and comparisons |
| `store.test.ts` | The in-memory store, locks, rate limits and household isolation |
| `action-route.test.ts` | The action endpoint: origin check, double taps, household checks, Got up rules, rate limits |

The tests run against the in-memory store with Inngest mocked, so they need no services or keys.

## Continuous integration

`.github/workflows/ci.yml` runs on every push to `main` and every pull request:

- **App:** `npm ci`, typecheck, tests, production build, and `npm audit` on production dependencies.
- **Docs:** builds this VitePress site.

## Dependabot

`.github/dependabot.yml` checks npm packages for the app and the docs, and GitHub Actions, every Monday. Minor and patch updates are grouped into one pull request.
