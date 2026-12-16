# Metrics and dashboard

Every service switches on when its variable is set and stays off otherwise. Metric writes run after the response with `waitUntil`, so they never slow down or break a request.

| Service | Variable | What it does |
| --- | --- | --- |
| Neon Postgres | `DATABASE_URL` or `POSTGRES_URL` | Writes runs, steps, fake service calls and API requests to `alarm_metrics` |
| Sentry | `SENTRY_DSN` | Server errors, failed runs (vetoes excluded) and browser errors |
| Google Analytics | `NEXT_PUBLIC_GA_ID` | Page views and one event per button press. Takes a `G-` or `GTM-` id |
| Power dashboard | `ADMIN_PASSWORD` | Turns on `/dashboard` |

## The power dashboard

`/dashboard` shows requests, error rate, runs, services, slow steps, traffic and recent problems for the last hour, day or week, in tabs.

- It stays off until `ADMIN_PASSWORD` (12 characters or more) is set.
- Signing in sets an 8 hour httpOnly cookie signed with that password.
- Five wrong tries lock the visitor's IP out for 15 minutes.
- `DASHBOARD_TIME_ZONE` sets the chart's time zone (default `Asia/Jakarta`).
- The Everyone, People and Automation switch picks whose traffic every tab shows. See [Automation](./automation).
- The automation line shows today's simulated households and pauses or resumes them.

## The metrics table

| Column | Example |
| --- | --- |
| `kind` | `run`, `step`, `service` or `request` |
| `name` | `executive-order`, `executive-order/check-weather`, `sign` |
| `status` | `completed`, `failed`, `retrying`, `ok`, `429`, `200`, `403` |
| `duration_ms` | how long it took |
| `household_id`, `order_id`, `run_id`, `attempt` | which demo and which try |
| `detail` | JSON extras such as the error message |

```sql
select name, status, count(*), round(avg(duration_ms)) as avg_ms
from alarm_metrics where kind = 'service' group by 1, 2 order by 1, 2;
```
