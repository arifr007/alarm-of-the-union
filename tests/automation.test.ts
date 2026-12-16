import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/redis", () => ({ redis: null }));
vi.stubEnv("SIMULATOR_DAILY_CAP", "2");

const { AUTOMATION_PREFIX, automationStatus, claimVisit, isAutomation, setAutomation } = await import("@/lib/automation");

describe("automation", () => {
  it("labels simulated households", () => {
    expect(isAutomation(`${AUTOMATION_PREFIX}abc`)).toBe(true);
    expect(isAutomation("hh-abc")).toBe(false);
    expect(isAutomation(null)).toBe(false);
  });

  it("stops at the daily cap", async () => {
    expect(await claimVisit()).toBe(true);
    expect(await claimVisit()).toBe(true);
    expect(await claimVisit()).toBe(false);
    expect((await automationStatus()).cap).toBe(2);
  });

  it("can be paused and resumed", async () => {
    expect((await setAutomation(false)).enabled).toBe(false);
    expect(await claimVisit()).toBe(false);
    expect((await setAutomation(true)).enabled).toBe(true);
  });

  it("stays off when the project setting says so", async () => {
    vi.stubEnv("SIMULATOR", "off");
    const status = await automationStatus();
    expect(status.enabled).toBe(false);
    expect(status.lockedOff).toBe(true);
    vi.stubEnv("SIMULATOR", "");
  });
});
