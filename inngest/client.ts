import { Inngest } from "inngest";
import { scoreMiddleware } from "inngest/experimental";

export const inngest = new Inngest({
  id: "alarm-of-the-union",
  middleware: [scoreMiddleware()],
  checkpointing: { maxRuntime: "40s" },
});
