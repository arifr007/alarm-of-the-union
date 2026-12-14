type TagWindow = { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };

export const TAG_ID = /^(G|GTM)-[A-Z0-9]+$/.test(process.env.NEXT_PUBLIC_GA_ID ?? "") ? process.env.NEXT_PUBLIC_GA_ID! : "";

export function track(event: string, params: Record<string, unknown> = {}) {
  const w = window as unknown as TagWindow;
  if (TAG_ID.startsWith("G-")) w.gtag?.("event", event, params);
  else if (TAG_ID) w.dataLayer?.push({ event, ...params });
}
