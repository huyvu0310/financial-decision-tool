import { describe, it, expect } from "vitest";
import { getRateForDate, resolveBaseRate, monthlyRate } from "./interest-engine";
import type { InterestConfig } from "./types";

const start = "2026-01-01";

describe("interest-engine", () => {
  it("fixed returns a constant rate every month", () => {
    const cfg: InterestConfig = { type: "fixed", fixedRate: 6.8 };
    expect(getRateForDate(cfg, "2026-01-01", start, 1)).toBe(6.8);
    expect(getRateForDate(cfg, "2040-01-01", start, 168)).toBe(6.8);
  });

  it("fixed-then-floating switches after the fixed window", () => {
    const cfg: InterestConfig = {
      type: "fixed-then-floating",
      fixedRate: 6.8,
      fixedMonths: 24,
      margin: 3.5,
      baseRateTimeline: [{ effectiveDate: "2026-01-01", baseRate: 5 }],
    };
    expect(getRateForDate(cfg, "2027-12-01", start, 24)).toBe(6.8); // last fixed month
    expect(getRateForDate(cfg, "2028-01-01", start, 25)).toBe(8.5); // 5 + 3.5
  });

  it("base-rate timeline resolves as a step function", () => {
    const timeline = [
      { effectiveDate: "2026-01-01", baseRate: 5 },
      { effectiveDate: "2026-07-01", baseRate: 5.3 },
      { effectiveDate: "2027-01-01", baseRate: 5.6 },
    ];
    expect(resolveBaseRate(timeline, "2026-03-01")).toBe(5);
    expect(resolveBaseRate(timeline, "2026-07-01")).toBe(5.3);
    expect(resolveBaseRate(timeline, "2026-12-31")).toBe(5.3);
    expect(resolveBaseRate(timeline, "2027-06-01")).toBe(5.6);
  });

  it("date before first timeline entry falls back to earliest rate", () => {
    const timeline = [{ effectiveDate: "2026-07-01", baseRate: 5.3 }];
    expect(resolveBaseRate(timeline, "2026-01-01")).toBe(5.3);
  });

  it("monthlyRate converts annual percent to monthly decimal", () => {
    expect(monthlyRate(6).toFixed(6)).toBe("0.005000"); // 6%/12 = 0.5%
  });
});
