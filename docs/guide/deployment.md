# Deploy to Vercel

1. Import the repository in Vercel. The framework is Next.js and no build settings need to change.
2. Add **Upstash Redis** from the Vercel Marketplace (free plan) and connect it. It sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`. `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` work too.
3. Install the **Inngest** Vercel integration. It sets `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` and syncs the app on every deploy. Without it, set both keys and sync `https://<your-app>.vercel.app/api/inngest` by hand.
4. Optionally set the demo and metrics variables from [Configuration](/reference/configuration), then redeploy.

## Free plan notes

- A batch holds at most 5 events on the free Inngest plan, which is why `write-press-log` uses 5.
- One full run is about 19 function runs and roughly 55 steps.
- There are no cron jobs or loops. Waits time out and the scorer gives up after at most 15 minutes.
- Every Redis key expires after six hours.

`NEXT_PUBLIC_*` values are baked in at build time, so redeploy after changing them.
