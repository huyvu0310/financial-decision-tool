import { describe, it, expect } from "vitest";
import {
  computeSavings,
  npv,
  irr,
  effectiveInterestCost,
  breakEven,
  returnOnEarlyRepayment,
  earlyRepaymentIrr,
} from "./metrics-engine";
import { generateBaseline, generateSchedule } from "./loan-engine";
import { toDec } from "./money";
import type { LoanConfig, EarlyRepayment } from "./types";

const config: LoanConfig = {
  amount: "1000000000",
  startDate: "2026-01-01",
  termYears: 20,
  repaymentMethod: "emi",
  currency: "VND",
  interest: { type: "fixed", fixedRate: 6.8 },
  penalty: {
    type: "percent-of-extra",
    rules: [
      { fromYear: 1, toYear: 1, value: 2 },
      { fromYear: 2, toYear: 2, value: 1.5 },
      { fromYear: 4, value: 0 },
    ],
  },
  recalcMode: "reduce-term",
};
const extras: EarlyRepayment[] = [
  { id: "e", date: "2027-01-01", amount: "200000000" },
];

describe("metrics-engine — NPV & IRR", () => {
  it("npv discounts to zero for a matched stream", () => {
    // -1000 now, +1010 next month at 12% p.a. (1%/month) → NPV ≈ 0
    const out = npv([toDec("-1000"), toDec("1010")], 12);
    expect(Math.abs(out.toNumber())).toBeLessThan(0.01);
  });

  it("irr of [-100, 101] is 1%/month ≈ 12.68% annualized", () => {
    const { rate, converged } = irr([toDec("-100"), toDec("101")]);
    expect(converged).toBe(true);
    expect(rate).toBeCloseTo(12.68, 1);
  });

  it("irr nominal mode reports monthly×12 (1%/month → 12%)", () => {
    const { rate } = irr([toDec("-100"), toDec("101")], { annualize: "nominal" });
    expect(rate).toBeCloseTo(12.0, 1);
  });

  it("irr returns not-converged when there is no sign change", () => {
    const { converged } = irr([toDec("100"), toDec("200")]);
    expect(converged).toBe(false);
  });
});

describe("metrics-engine — derived loan metrics", () => {
  const baseline = generateBaseline(config);
  const optimized = generateSchedule(config, extras);

  it("effective interest cost of a vanilla loan equals its nominal rate (6.8%)", () => {
    const { rate, converged } = effectiveInterestCost(baseline, config.amount);
    expect(converged).toBe(true);
    expect(rate).toBeCloseTo(6.8, 1); // nominal, comparable to the quoted rate
  });

  it("prepayment + penalty shifts the effective cost above the nominal rate", () => {
    const { rate } = effectiveInterestCost(optimized, config.amount);
    expect(rate).toBeGreaterThan(6.8); // penalty adds real cost
  });

  it("savings: positive interest saved, net = saved − penalty, months reduced", () => {
    const s = computeSavings(baseline, optimized);
    expect(toDec(s.interestSaved).gt(0)).toBe(true);
    expect(toDec(s.penaltyPaid).gt(0)).toBe(true);
    expect(toDec(s.netSavings).toFixed()).toBe(
      toDec(s.interestSaved).minus(toDec(s.penaltyPaid)).toFixed(),
    );
    expect(s.monthsReduced).toBeGreaterThan(0);
  });

  it("break-even returns a finite positive month", () => {
    const be = breakEven(baseline, optimized);
    expect(be.months).not.toBeNull();
    expect(be.months!).toBeGreaterThan(0);
    expect(be.monthlyInterestSaved.gt(0)).toBe(true);
  });

  it("return on early repayment = interestSaved / extra", () => {
    const s = computeSavings(baseline, optimized);
    const roi = returnOnEarlyRepayment(s.interestSaved, optimized.totals.totalExtra);
    expect(roi.gt(0)).toBe(true);
  });

  it("early-repayment IRR converges to a positive annual return", () => {
    const { rate, converged } = earlyRepaymentIrr(baseline, optimized);
    expect(converged).toBe(true);
    expect(rate).toBeGreaterThan(0);
  });
});
