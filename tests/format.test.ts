import { describe, expect, it } from "vitest";
import { delta, label, ms, pct, plural, secs } from "@/components/dashboard/format";

describe("dashboard format", () => {
  it("formats numbers for people", () => {
    expect(ms(250)).toBe("250 ms");
    expect(ms(1500)).toBe("1.5 s");
    expect(ms(null)).toBe("–");
    expect(secs(45)).toBe("45 s");
    expect(secs(180)).toBe("3 min");
    expect(pct(1, 4)).toBe("25%");
    expect(pct(1, 0)).toBe("–");
    expect(plural(1, "order")).toBe("1 order");
    expect(plural(3, "order")).toBe("3 orders");
    expect(label("vetoed-by-silence")).toBe("Vetoed by silence");
  });

  it("compares with the previous window", () => {
    expect(delta(0, 0).tone).toBe("flat");
    expect(delta(12, 10)).toEqual({ text: "▲ 20% vs before", tone: "up" });
    expect(delta(12, 10, true).tone).toBe("bad");
    expect(delta(8, 10, true).tone).toBe("good");
  });
});
