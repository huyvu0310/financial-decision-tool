import { describe, it, expect } from "vitest";
import {
  buildRepayments,
  compareScenarios,
  recommendEarlyRepayment,
} from "./scenario-engine";
import { compareRepayVsInvest } from "./investment-engine";
import { generateBaseline, generateSchedule } from "./loan-engine";
import { interestPaidYearly, remainingPrincipalSeries } from "./chart-engine";
import { toDec } from "./money";
import type { LoanConfig, Scenario } from "./types";

const config: LoanConfig = {
  amount: "1000000000",
  startDate: "2026-01-01",
  termYears: 20,
  repaymentMethod: "emi",
  currency: "VND",
  interest: { type: "fixed", fixedRate: 6.8 },
  penalty: {
    type: "percent-of-extra",
    rules: [{ fromYear: 1, toYear: 3, value: 1 }, { fromYear: 4, value: 0 }],
  },
  recalcMode: "reduce-term",
};

describe("scenario-engine", () => {
  it("fixed-annual generates one repayment per year", () => {
    const r = buildRepayments({ type: "fixed-annual", amount: "50000000" }, config);
    expect(r.length).toBe(20);
    expect(r[0].date).toBe("2027-01-01");
  });

  it("threshold fires whenever accrued savings cross the threshold", () => {
    const r = buildRepayments(
      { type: "threshold", monthlySavings: "30000000", threshold: "300000000" },
      config,
    );
    expect(r.length).toBeGreaterThan(0);
    expect(toDec(r[0].amount).toFixed()).toBe("300000000");
  });

  it("lump-after-years produces a single dated repayment", () => {
    const r = buildRepayments(
      { type: "lump-after-years", amount: "500000000", afterYears: 5 },
      config,
    );
    expect(r.length).toBe(1);
    expect(r[0].date).toBe("2031-01-01");
  });

  it("compareScenarios ranks an aggressive strategy as saving more", () => {
    const scenarios: Scenario[] = [
      { id: "a", name: "No repayment", strategy: { type: "none" } },
      {
        id: "b",
        name: "50M/year",
        strategy: { type: "fixed-annual", amount: "50000000" },
      },
    ];
    const { results } = compareScenarios(config, scenarios);
    expect(toDec(results[0].savings.netSavings).toFixed()).toBe("0");
    expect(toDec(results[1].savings.netSavings).gt(0)).toBe(true);
  });

  it("recommendation flips on net savings", () => {
    const baseline = generateBaseline(config);
    const good = generateSchedule(config, [
      { id: "g", date: "2031-01-01", amount: "300000000" }, // year 6, no penalty
    ]);
    expect(recommendEarlyRepayment(baseline, good).recommended).toBe(true);

    const noop = generateBaseline(config);
    expect(recommendEarlyRepayment(baseline, noop).recommended).toBe(false);
  });
});

describe("investment-engine", () => {
  it("recommends investing when return far exceeds the loan rate", () => {
    const out = compareRepayVsInvest(config, "300000000", {
      expectedReturn: 20,
      tax: 0,
      inflation: 0,
      horizonYears: 10,
    });
    expect(out.recommendation).toBe("invest");
  });

  it("recommends repaying when return is below the loan rate", () => {
    const out = compareRepayVsInvest(config, "300000000", {
      expectedReturn: 2,
      tax: 0,
      inflation: 0,
      horizonYears: 10,
    });
    expect(out.recommendation).toBe("repay");
  });
});

describe("chart-engine", () => {
  it("yearly interest sums to total interest", () => {
    const s = generateBaseline(config);
    const yearly = interestPaidYearly(s);
    const sum = yearly.reduce((a, p) => a + p.interest, 0);
    expect(Math.abs(sum - toDec(s.totals.totalInterest).toNumber())).toBeLessThan(50);
  });

  it("principal series aligns baseline and optimized lengths", () => {
    const base = generateBaseline(config);
    const opt = generateSchedule(config, [{ id: "x", date: "2031-01-01", amount: "300000000" }]);
    const series = remainingPrincipalSeries(base, opt);
    expect(series.length).toBe(base.rows.length);
    expect(series[0].original).toBeGreaterThan(series[1].original);
  });
});
