import type { Range } from "@/lib/dashboard";

export const C = { blue: "#3366c2", orange: "#e0782f", teal: "#14a085", yellow: "#d9a514", red: "#b22234" };
export const RANGES: Range[] = ["1h", "24h", "7d"];
export const RANGE_TEXT: Record<Range, string> = { "1h": "hour", "24h": "24 hours", "7d": "7 days" };
export const TABS = [
  { id: "overview", label: "Overview" },
  { id: "orders", label: "Orders" },
  { id: "workflows", label: "Workflows" },
  { id: "services", label: "Services" },
  { id: "traffic", label: "Traffic" },
  { id: "problems", label: "Problems" },
] as const;
export type Tab = (typeof TABS)[number]["id"];
export const REFRESH_MS = 30_000;

export type Row = Record<string, string | number | null>;
