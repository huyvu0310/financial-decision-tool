import { describe, it, expect } from "vitest";
import { generateSchedule, generateBaseline, computeEmi } from "./loan-engine";
import { toDec, add } from "./money";
import type { LoanConfig, EarlyRepayment } from "./types";

// 1,000,000,000 VND @ 6.8% fixed, 20y EMI. Reference EMI = 7,633,395.32 (computed
// independently in plain JS), month-1 interest = 5,666,666.67, EP step = 4,166,666.67.
const baseConfig: LoanConfig = {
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
      { fromYear: 3, toYear: 3, value: 1 },
      { fromYear: 4, value: 0 },
    ],
  },
  recalcMode: "reduce-term",
};

const sumPrincipal = (rows: { principal: string; extraPayment: string }[]) =>
  rows.reduce((acc, r) => add(add(acc, r.principal), r.extraPayment), toDec("0"));

describe("loan-engine — EMI amortization", () => {
  const s = generateBaseline(baseConfig);

  it("runs exactly the full term with no extras", () => {
    expect(s.totals.monthCount).toBe(240);
  });

  it("matches reference EMI and month-1 interest", () => {
    expect(toDec(s.rows[0].scheduledPayment).toDecimalPlaces(2).toFixed(2)).toBe(
      "7633395.32",
    );
    expect(toDec(s.rows[0].interest).toDecimalPlaces(2).toFixed(2)).toBe("5666666.67");
  });

  it("keeps EMI constant across months (fixed rate)", () => {
    expect(s.rows[0].scheduledPayment).toBe(s.rows[100].scheduledPayment);
  });

  it("fully amortizes — final balance is exactly zero", () => {
    expect(toDec(s.rows[s.rows.length - 1].endingPrincipal).toFixed()).toBe("0");
  });

  it("total principal repaid equals the original amount", () => {
    expect(sumPrincipal(s.rows).toDecimalPlaces(0).toFixed()).toBe("1000000000");
  });

  it("computeEmi handles a 0% rate as straight-line", () => {
    expect(computeEmi(toDec("1200"), toDec("0"), 12).toFixed()).toBe("100");
  });
});

describe("loan-engine — Equal Principal", () => {
  const s = generateBaseline({ ...baseConfig, repaymentMethod: "equal-principal" });

  it("keeps principal constant and payment decreasing", () => {
    expect(toDec(s.rows[0].principal).toDecimalPlaces(2).toFixed(2)).toBe("4166666.67");
    expect(toDec(s.rows[1].scheduledPayment).lt(toDec(s.rows[0].scheduledPayment))).toBe(
      true,
    );
  });

  it("fully amortizes to zero", () => {
    expect(toDec(s.rows[s.rows.length - 1].endingPrincipal).toFixed()).toBe("0");
    expect(s.totals.monthCount).toBe(240);
  });
});

describe("loan-engine — floating-rate EMI recompute", () => {
  const floatingConfig: LoanConfig = {
    ...baseConfig,
    interest: {
      type: "fixed-then-floating",
      fixedRate: 6.8,
      fixedMonths: 24,
      margin: 3.5,
      baseRateTimeline: [
        { effectiveDate: "2026-01-01", baseRate: 5 }, // floating = 8.5%
        { effectiveDate: "2030-01-01", baseRate: 7 }, // floating = 10.5%
      ],
    },
  };

  it("recomputes EMI when the rate steps up, still fully amortizing", () => {
    const s = generateBaseline(floatingConfig);
    const m24 = s.rows.find((r) => r.month === 24)!; // last fixed month
    const m25 = s.rows.find((r) => r.month === 25)!; // first floating month
    expect(m24.interestRate).toBe(6.8);
    expect(m25.interestRate).toBe(8.5);
    // EMI rises after the rate increase
    expect(toDec(m25.scheduledPayment).gt(toDec(m24.scheduledPayment))).toBe(true);
    // and again at the 2030 base-rate step
    const m48 = s.rows.find((r) => r.month === 48)!; // 2030-01
    expect(m48.interestRate).toBe(10.5);
    expect(s.totals.monthCount).toBe(240);
    expect(toDec(s.rows[s.rows.length - 1].endingPrincipal).toFixed()).toBe("0");
  });
});

describe("loan-engine — early repayment & recalc modes", () => {
  const extras: EarlyRepayment[] = [
    { id: "e1", date: "2027-01-01", amount: "200000000", note: "Bonus" },
  ];

  it("reduce-term: shortens the loan, charges penalty", () => {
    const s = generateSchedule(baseConfig, extras);
    expect(s.totals.monthCount).toBeLessThan(240);
    expect(toDec(s.totals.totalPenalty).gt(0)).toBe(true); // year 2 → 1.5%
    expect(toDec(s.rows[s.rows.length - 1].endingPrincipal).toFixed()).toBe("0");
  });

  it("reduce-payment: keeps full term, lowers later EMI", () => {
    const s = generateSchedule({ ...baseConfig, recalcMode: "reduce-payment" }, extras);
    expect(s.totals.monthCount).toBe(240);
    // EMI after the extra (year 2) is lower than the original EMI
    const after = s.rows.find((r) => r.month === 20)!;
    expect(toDec(after.scheduledPayment).lt(toDec(s.rows[0].scheduledPayment))).toBe(true);
  });

  it("reduce-term saves more interest than reduce-payment for the same extra", () => {
    const term = generateSchedule(baseConfig, extras);
    const pay = generateSchedule({ ...baseConfig, recalcMode: "reduce-payment" }, extras);
    expect(toDec(term.totals.totalInterest).lt(toDec(pay.totals.totalInterest))).toBe(true);
  });

  it("equal-principal reduce-payment keeps full term and lowers principal step", () => {
    const s = generateSchedule(
      { ...baseConfig, repaymentMethod: "equal-principal", recalcMode: "reduce-payment" },
      extras,
    );
    expect(s.totals.monthCount).toBe(240);
    const after = s.rows.find((r) => r.month === 20)!;
    // principal step drops after the year-2 extra payment
    expect(toDec(after.principal).lt(toDec(s.rows[0].principal))).toBe(true);
    expect(toDec(s.rows[s.rows.length - 1].endingPrincipal).toFixed()).toBe("0");
  });

  it("extra larger than balance closes the loan without negative balance", () => {
    const big: EarlyRepayment[] = [
      { id: "b", date: "2027-01-01", amount: "5000000000", note: "payoff" },
    ];
    const s = generateSchedule(baseConfig, big);
    expect(toDec(s.rows[s.rows.length - 1].endingPrincipal).toFixed()).toBe("0");
    expect(s.rows.every((r) => toDec(r.endingPrincipal).gte(0))).toBe(true);
  });
});

describe("loan-engine — fixed-fee penalty charged once per month (smell #1)", () => {
  const fixedFeeConfig: LoanConfig = {
    ...baseConfig,
    penalty: {
      type: "fixed-fee",
      rules: [{ fromYear: 1, toYear: 3, value: 2000000 }, { fromYear: 4, value: 0 }],
    },
  };

  it("charges the flat fee once, not once per extra, when several extras land in the same month", () => {
    // Both dates fall in the (2026-12-01, 2027-01-01] window that the engine
    // buckets into the same target payment month (month 12).
    const twoExtrasSameMonth: EarlyRepayment[] = [
      { id: "a", date: "2026-12-15", amount: "50000000" },
      { id: "b", date: "2027-01-01", amount: "30000000" },
    ];
    const s = generateSchedule(fixedFeeConfig, twoExtrasSameMonth);
    const row = s.rows.find((r) => toDec(r.extraPayment).gt(0))!;
    expect(toDec(row.penalty).toFixed()).toBe("2000000"); // once, not 4,000,000
    expect(toDec(s.totals.totalPenalty).toFixed()).toBe("2000000");
  });

  it("charges the flat fee once per distinct month across multiple months", () => {
    const twoMonths: EarlyRepayment[] = [
      { id: "a", date: "2027-01-01", amount: "50000000" },
      { id: "b", date: "2027-06-01", amount: "30000000" },
    ];
    const s = generateSchedule(fixedFeeConfig, twoMonths);
    expect(toDec(s.totals.totalPenalty).toFixed()).toBe("4000000"); // 2M x 2 months
  });
});
