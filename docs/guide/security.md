# Security

## Households

- Each browser gets a random 128-bit household id in an httpOnly, SameSite=Lax cookie. It never appears in the page or the URL.
- Every store key, event and `waitForEvent` match includes the household id, so one visitor can never sign, veto or confirm another household's order.
- Order ids are random (`EO-` plus 6 hex characters) and are always checked against the caller's own household.
- The Realtime channel name is a hash of the household id, and the token is minted server side for the caller's own household only.

## The action endpoint

`POST /api/action` runs these checks before it sends any event:

1. **Same origin.** A request whose `Origin` host differs from `Host` gets a 403.
2. **Bot check.** Vercel BotID, paused while `BOTID=off`.
3. **Rate limits.** 120 requests a minute per IP and 90 per household. Extra requests get a 429 with a friendly message.
4. **One order at a time.** A 5 second lock per household stops a double tap from creating two orders.
5. **State checks.** Sign and Veto need an order awaiting a signature. Got up needs the current order to be waking and the member to be awake.
6. **Idempotent events.** Each event carries an id built from household, order and action, so Inngest drops duplicates.

Errors shown in the UI are friendly sentences. Details go to Sentry, never to the page.

## Headers

Every response sends:

- `Content-Security-Policy` limiting scripts, frames and connections to the app and the analytics hosts, with `frame-ancestors 'none'`
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy` turning off camera, microphone, geolocation and payment
- No `X-Powered-By`

Vercel adds `Strict-Transport-Security`.

## Dashboard

The admin password is never stored in the browser. The session cookie is an HMAC signed with it, and the client IP comes from Vercel's own header rather than `x-forwarded-for`.

## Dependencies

Dependabot opens weekly update pull requests, and CI fails on high severity advisories in production dependencies. `overrides` in `package.json` pins transitive packages, such as the `zod` bundled by Inngest, to patched versions.

## Reporting a problem

Please open a private security advisory on GitHub rather than a public issue.
