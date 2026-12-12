import type { NextConfig } from "next";
import { withBotId } from "botid/next/config";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN || "",
    NEXT_PUBLIC_GA_ID: process.env.NEXT_PUBLIC_GA_ID || process.env.GA_ID || process.env.GTM_ID || "",
  },
};

export default withBotId(nextConfig);
