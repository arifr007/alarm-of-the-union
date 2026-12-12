import { GoogleAnalytics, GoogleTagManager } from "@next/third-parties/google";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./guide.css";

export const metadata: Metadata = {
  title: "The Alarm of the Union",
  description: "One wake-up alarm at 6:30 a.m., rung through all twelve Inngest primitives.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

const tagId = process.env.NEXT_PUBLIC_GA_ID;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
      {tagId?.startsWith("GTM-") && <GoogleTagManager gtmId={tagId} />}
      {tagId?.startsWith("G-") && <GoogleAnalytics gaId={tagId} />}
    </html>
  );
}
