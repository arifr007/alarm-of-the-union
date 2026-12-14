# HTTP API

All routes are same-origin and tied to the caller's household cookie.

## `GET /api/state`

Returns the household's state. Never cached.

```json
{
  "household": "AB12",
  "orders": [{ "orderId": "EO-3F9A1C", "status": "sleeping", "note": "", "requestedAt": 0, "updatedAt": 0 }],
  "cabinet": { "dad": { "status": "asleep", "note": "", "at": 0 } },
  "primitives": { "5": { "status": "waiting", "note": "", "at": 0 } },
  "meta": { "currentOrderId": "EO-3F9A1C" },
  "log": [{ "at": 0, "text": "A Snow Day was declared!" }],
  "press": [],
  "settings": { "APPROVAL_TIMEOUT": "2m", "ALARM_DELAY_SECONDS": "30", "REACTION_TIMEOUT": "2m", "store": "upstash-redis" }
}
```

## `POST /api/action`

Body: `{ "action": string, "orderId"?: string, "memberId"?: string, "chaos"?: boolean }`

| Action | Needs | Sends |
| --- | --- | --- |
| `sign-executive-order` | no open order | `alarm.requested` |
| `sign` | `orderId` awaiting a signature | `order.signed` |
| `veto` | `orderId` awaiting a signature | `order.vetoed` |
| `snow-day` | nothing | `day-off.declared` |
| `snooze` | nothing | `snooze.pressed` |
| `got-up` | current `orderId` waking, `memberId` awake | `member.got-up`, `press.log` |
| `new-household` | nothing | issues a fresh household cookie |

Responses are `{ "ok": true }` or `{ "ok": false, "error": "a friendly sentence" }`.

| Status | Meaning |
| --- | --- |
| 400 | Missing or unknown input |
| 403 | Another site, or a bot |
| 409 | The order isn't in the right state, or an order is already on its way |
| 429 | Too many taps |
| 500 | Something failed; details go to Sentry |

## `GET|POST|PUT /api/inngest`

The Inngest serve endpoint. Inngest signs its own requests.

## `GET /dashboard/data?range=1h|24h|7d`

Dashboard data. Needs the admin session cookie, otherwise 401. Returns 503 when no metrics database is set.
