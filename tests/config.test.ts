import { describe, expect, it } from "vitest";
import { alarmTime } from "@/lib/config";

describe("alarmTime", () => {
  it("rings after the demo delay", () => {
    const signed = new Date("2026-12-14T10:00:00Z");
    expect(alarmTime(signed)).toBe("2026-12-14T10:00:30.000Z");
  });
});
