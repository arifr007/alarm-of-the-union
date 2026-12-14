# Lessons learned

- **Concurrency counts executing steps, not waiting runs.** An order paused on a signature doesn't hold its slot, so the visible Secret Service lane lives in `wake-member`, where every run is busy work.
- **Waiting for either of two events.** The order races two `waitForEvent` steps. With `group.parallel({ mode: "race" })` the later steps stayed parked until the losing wait timed out, so the function sets `optimizeParallelism: false` and uses `Promise.race`. The SDK logs a deprecation notice for that option.
- **Negative priority delays a run even with no competition**, so Dad gets `0` and everyone else gets a head start.
- **Retry timing.** Chaos mode's weather failure uses normal backoff (about 35 seconds in the Dev Server). The Speaker Gateway's 429 retries after exactly 3 seconds.
- **Upstash returns hashes as a flat list** when automatic deserialization is off, so the store turns `[field, value, ...]` back into an object.
- **Match waits on more than one id.** Matching on `orderId` alone let a guessed id cross households, so every wait now matches the household too.
