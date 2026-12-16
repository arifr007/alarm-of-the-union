# Automation

A scheduled Inngest function, `simulate-household`, plays the app the way a visitor would so the app keeps getting used. It runs in the background and never touches a real visitor's household.

## What one simulated visit does

1. Every two hours at minute 7 (UTC) the function wakes up and waits a random 0 to 45 minutes.
2. It opens a new household with an id that starts with `sim-`. Real visitors get `hh-` ids from their cookie, so the two can never mix.
3. It signs an Executive Order, sometimes in Chaos mode.
4. The First Lady reads it for a few seconds, then signs (about 82%), vetoes (10%) or ignores it until it times out (8%).
5. After signing, the house sleeps, mashes Snooze a few times, or declares a Snow Day.
6. When Dad has been woken, a random part of the cabinet presses "Got up". Dad usually follows after a lie-in, and sometimes stays in bed.

Every choice is made inside a step, so a retry replays the same visit. The actions go through the same code as the API route (`src/lib/actions.ts`), so the workflows run exactly as they do for people.

## Labels and the dashboard

Simulated data is kept, not deleted, and marked as automation:

- Request metrics carry `service = 'simulator'` and `detail.automation = true`.
- Every row for a simulated household has a `household_id` that starts with `sim-`.
- The simulator's own runs and steps are named `simulate-household`.

The dashboard's Everyone, People and Automation switch filters every tab on those marks. Household state in Redis still expires after 6 hours like any other household. The metrics stay in Postgres.

## Limits and switches

| Setting | Default | What it does |
| --- | --- | --- |
| `SIMULATOR` | on | `off` stops every simulated visit |
| `SIMULATOR_DAILY_CAP` | `12` | Most simulated households per UTC day |
| Dashboard button | on | Pauses or resumes automation without a redeploy |

Only one simulated visit runs at a time (`singleton: skip`). A full visit measured about 96 Inngest executions (25 runs and 71 steps), so 12 a day comes to roughly 30,000 a month. The free plan's 50,000 cap is enforced, and going over it would also stop real visitors, so raise the cap with care.

To try one now, invoke `simulate-household` from the Inngest dashboard. A manual run skips the random wait but still respects the switches and the cap.
