import { describe, it, expect } from "vitest";
import { buildRepayments, compareScenarios, runScenario } from "./scenario-engine";
import { recommendEarlyRepayment } from "./recommendation-engine";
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

  it("fixed-monthly adds the surplus over the bank's scheduled payment each month", () => {
    // Bank EMI ~7.63M; paying 10M/month → ~2.37M extra principal each month.
    const r = buildRepayments({ type: "fixed-monthly", monthlyPayment: "10000000" }, config);
    expect(r.length).toBeGreaterThan(0);
    expect(toDec(r[0].amount).toDecimalPlaces(0).toNumber()).toBeCloseTo(2366605, -3);
    // Running the scenario must shorten the loan and never go negative.
    const { schedule } = runScenario(config, { type: "fixed-monthly", monthlyPayment: "10000000" });
    expect(schedule.totals.monthCount).toBeLessThan(240);
    expect(toDec(schedule.rows[schedule.rows.length - 1].endingPrincipal).toFixed()).toBe("0");
  });

  it("fixed-monthly below the bank EMI produces no extra payments", () => {
    const r = buildRepayments({ type: "fixed-monthly", monthlyPayment: "1000000" }, config);
    expect(r.length).toBe(0);
  });

  it("threshold fires whenever accrued savings cross the threshold", () => {
    const r = buildRepayments(
      { type: "threshold", monthlySavings: "30000000", threshold: "300000000" },
      config,
    );
    expect(r.length).toBeGreaterThan(0);
    expect(toDec(r[0].amount).toFixed()).toBe("300000000");
  });

  it("bonus keeps valid rows, drops empty ones, and sanitizes dotted amounts", () => {
    const r = buildRepayments(
      {
        type: "bonus",
        repayments: [
          { id: "a", date: "2027-08-01", amount: "100.000.000" }, // vi dotted → 100M
          { id: "b", date: "", amount: "50000000" }, // no date → dropped
          { id: "c", date: "2028-01-01", amount: "" }, // no amount → dropped
        ],
      },
      config,
    );
    expect(r.length).toBe(1);
    expect(r[0].id).toBe("a");
    expect(r[0].amount).toBe("100000000");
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
    expect(recommendEarlyRepayment(baseline, good, config).recommended).toBe(true);

    const noop = generateBaseline(config);
    expect(recommendEarlyRepayment(baseline, noop, config).recommended).toBe(false);
  });

  it("fixed-annual honors the chosen month-of-year (§17 smell #4)", () => {
    // Loan starts January 2026; ask for annual repayments every June.
    const r = buildRepayments(
      { type: "fixed-annual", amount: "50000000", month: 6 },
      config,
    );
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].date).toBe("2026-06-01"); // year 1, June (5 months after start)
    expect(r[1].date).toBe("2027-06-01"); // year 2, June
  });

  it("fixed-annual without a month preserves the original anniversary behavior", () => {
    const r = buildRepayments({ type: "fixed-annual", amount: "50000000" }, config);
    expect(r[0].date).toBe("2027-01-01");
  });

  it("fixed-annual with month equal to the start month preserves anniversary behavior", () => {
    // startDate is 2026-01-01 (January); choosing January should behave the
    // same as the undefined case (year*12), not fire at month 0.
    const r = buildRepayments(
      { type: "fixed-annual", amount: "50000000", month: 1 },
      config,
    );
    expect(r[0].date).toBe("2027-01-01");
  });

  it("break-even measured from the first extra (not loan start) stays within the remaining penalty period (§17, M-1)", () => {
    // Short, high penalty band (year 1 only, 5%) + a modest early repayment
    // placed in month 3 of year 1. `be.months` (absolute from loan start) is
    // 11; the penalty band ends at month 12, leaving 10 months from the
    // extra's date — but break-even measured FROM THE EXTRA is only 9
    // months, comfortably inside that 10-month window, so prepaying is
    // genuinely fine. Before the M-1 fix, this compared the ABSOLUTE
    // break-even (11) against the RELATIVE remaining window (10) — a
    // reference-frame mismatch that incorrectly flagged this as "penalty
    // period exceeded" and flipped the recommendation to false.
    const highPenaltyConfig: LoanConfig = {
      ...config,
      penalty: {
        type: "percent-of-extra",
        rules: [{ fromYear: 1, toYear: 1, value: 5 }, { fromYear: 2, value: 0 }],
      },
    };
    const baseline = generateBaseline(highPenaltyConfig);
    const optimized = generateSchedule(highPenaltyConfig, [
      { id: "e", date: "2026-03-01", amount: "20000000" }, // month 3 of year 1
    ]);
    const rec = recommendEarlyRepayment(baseline, optimized, highPenaltyConfig);
    expect(rec.recommended).toBe(true);
    expect(rec.reasons).not.toContain(
      "Điểm hòa vốn vượt quá thời gian còn lại của kỳ phạt",
    );
  });

  it("still flags a genuinely-too-slow break-even for a LATE first extra, measured from the extra's own date (§17, M-1)", () => {
    // First extra falls in month 19 (well after month 1) — the exact class
    // of case M-1 targets: with the frame bug, comparing the ABSOLUTE
    // break-even (20) against the 5-month remaining penalty window always
    // over-flagged for late extras. Here the CORRECT relative break-even
    // (measured from the extra) is only 1 month — well inside the 5-month
    // window — so this must NOT be flagged, even though the extra is late.
    const lateConfig: LoanConfig = {
      ...config,
      penalty: {
        type: "percent-of-extra",
        rules: [{ fromYear: 1, toYear: 2, value: 0.3 }, { fromYear: 3, value: 0 }],
      },
    };
    const baseline = generateBaseline(lateConfig);
    const optimized = generateSchedule(lateConfig, [
      { id: "e", date: "2027-08-01", amount: "600000000" }, // month 19
    ]);
    const rec = recommendEarlyRepayment(baseline, optimized, lateConfig);
    expect(rec.recommended).toBe(true);
    expect(rec.reasons).not.toContain(
      "Điểm hòa vốn vượt quá thời gian còn lại của kỳ phạt",
    );
  });

  it("still flags a GENUINE break-even-exceeds-remaining-penalty-period case, correctly framed (§17, M-1)", () => {
    // Late extra (month 22) with a break-even that is legitimately slow
    // relative to the extra's own date (9 months) versus only 2 months left
    // in the penalty band from that date — the fixed comparison must still
    // catch this real case (the fix only corrects the reference frame, it
    // does not disable the check).
    const highPenaltyConfig: LoanConfig = {
      ...config,
      penalty: {
        type: "percent-of-extra",
        rules: [{ fromYear: 1, toYear: 2, value: 5 }, { fromYear: 3, value: 0 }],
      },
    };
    const baseline = generateBaseline(highPenaltyConfig);
    const optimized = generateSchedule(highPenaltyConfig, [
      { id: "e", date: "2027-11-01", amount: "10000000" }, // month 22
    ]);
    const rec = recommendEarlyRepayment(baseline, optimized, highPenaltyConfig);
    expect(rec.recommended).toBe(false);
    expect(rec.reasons).toContain(
      "Điểm hòa vốn vượt quá thời gian còn lại của kỳ phạt",
    );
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
