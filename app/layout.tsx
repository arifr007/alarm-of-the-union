import type { Metadata, Viewport } from "next";
import { TAG_ID } from "../lib/track";
import "./globals.css";
import "./guide.css";

export const metadata: Metadata = {
  title: "The Alarm of the Union",
  description: "One wake-up alarm at 6:30 a.m., rung through all twelve Inngest primitives.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

const tagSrc = TAG_ID.startsWith("GTM-")
  ? `https://www.googletagmanager.com/gtm.js?id=${TAG_ID}`
  : `https://www.googletagmanager.com/gtag/js?id=${TAG_ID}`;

const tagBoot = `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());${TAG_ID.startsWith("G-") ? `\ngtag('config', '${TAG_ID}');` : ""}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {TAG_ID && <script async src={tagSrc} />}
        {TAG_ID && <script dangerouslySetInnerHTML={{ __html: tagBoot }} />}
      </head>
      <body>{children}</body>
    </html>
  );
}
