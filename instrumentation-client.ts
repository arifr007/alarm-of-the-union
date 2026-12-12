import * as Sentry from "@sentry/nextjs";
import { initBotId } from "botid/client/core";

initBotId({ protect: [{ path: "/api/action", method: "POST" }] });

if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  Sentry.init({ dsn: process.env.NEXT_PUBLIC_SENTRY_DSN, environment: process.env.NEXT_PUBLIC_VERCEL_ENV });
}
