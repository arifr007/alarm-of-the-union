import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/redis", () => ({ redis: null }));

const { AUTOMATION_PREFIX, automationStatus, isAutomation, setAutomation, shouldVisit } = await import("@/lib/automation");

describe("automation", () => {
  it("labels simulated households", () => {
    expect(isAutomation(`${AUTOMATION_PREFIX}abc`)).toBe(true);
    expect(isAutomation("hh-abc")).toBe(false);
    expect(isAutomation(null)).toBe(false);
  });

  it("visits while it is on", async () => {
    expect(await shouldVisit()).toBe(true);
  });

  it("can be paused and resumed", async () => {
    expect((await setAutomation(false)).enabled).toBe(false);
    expect(await shouldVisit()).toBe(false);
    expect((await setAutomation(true)).enabled).toBe(true);
  });

  it("stays off when the project setting says so", async () => {
    vi.stubEnv("SIMULATOR", "off");
    const status = await automationStatus();
    expect(status.enabled).toBe(false);
    expect(status.lockedOff).toBe(true);
    expect(await shouldVisit()).toBe(false);
    vi.stubEnv("SIMULATOR", "");
  });
});
