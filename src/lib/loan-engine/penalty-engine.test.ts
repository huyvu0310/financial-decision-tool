import { describe, it, expect } from "vitest";
import { computePenalty, resolvePenaltyRate } from "./penalty-engine";
import { toDec, fromDec } from "./money";
import type { PenaltyConfig } from "./types";

const rules = [
  { fromYear: 1, toYear: 1, value: 2 },
  { fromYear: 2, toYear: 2, value: 1.5 },
  { fromYear: 3, toYear: 3, value: 1 },
  { fromYear: 4, value: 0 }, // open-ended "Year 4+"
];

describe("penalty-engine", () => {
  it("resolves banded rates incl. open-ended Year 4+", () => {
    expect(resolvePenaltyRate(rules, 1)).toBe(2);
    expect(resolvePenaltyRate(rules, 2)).toBe(1.5);
    expect(resolvePenaltyRate(rules, 3)).toBe(1);
    expect(resolvePenaltyRate(rules, 5)).toBe(0);
    expect(resolvePenaltyRate(rules, 20)).toBe(0);
  });

  it("percent-of-extra: extra * rate%", () => {
    const cfg: PenaltyConfig = { type: "percent-of-extra", rules };
    // Year 1, 2% of 100,000,000 = 2,000,000
    expect(fromDec(computePenalty(cfg, 1, toDec("100000000"), toDec("900000000")))).toBe(
      "2000000",
    );
  });

  it("percent-of-remaining: remaining * rate%", () => {
    const cfg: PenaltyConfig = { type: "percent-of-remaining", rules };
    // Year 2, 1.5% of 800,000,000 = 12,000,000
    expect(fromDec(computePenalty(cfg, 2, toDec("50000000"), toDec("800000000")))).toBe(
      "12000000",
    );
  });

  it("fixed-fee: flat value when a band applies", () => {
    const cfg: PenaltyConfig = {
      type: "fixed-fee",
      rules: [{ fromYear: 1, toYear: 3, value: 5000000 }, { fromYear: 4, value: 0 }],
    };
    expect(fromDec(computePenalty(cfg, 2, toDec("50000000"), toDec("800000000")))).toBe(
      "5000000",
    );
  });

  it("zero penalty in the free period (Year 4+)", () => {
    const cfg: PenaltyConfig = { type: "percent-of-extra", rules };
    expect(fromDec(computePenalty(cfg, 5, toDec("100000000"), toDec("500000000")))).toBe(
      "0",
    );
  });
});
