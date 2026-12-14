import { Inngest } from "inngest";
import { scoreMiddleware } from "inngest/experimental";
import { MetricsMiddleware } from "@/inngest/middleware";

export const inngest = new Inngest({
  id: "alarm-of-the-union",
  middleware: [scoreMiddleware(), MetricsMiddleware],
  checkpointing: { maxRuntime: "40s" },
});
