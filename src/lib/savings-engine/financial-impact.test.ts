import { describe, it, expect } from "vitest";
import { generateBaseline } from "@/lib/loan-engine";
import type { LoanConfig } from "@/lib/loan-engine";
import { computeFinancialImpact, deriveTotalSavingsRemaining } from "./financial-impact";
import type { SavingsAccount, WithdrawalPlan } from "./types";

const baseConfig: LoanConfig = {
  amount: "0", // overridden by computeFinancialImpact per call
  startDate: "2026-01-01",
  termYears: 20,
  repaymentMethod: "emi",
  currency: "VND",
  interest: { type: "fixed", fixedRate: 6.8 },
  penalty: { type: "percent-of-extra", rules: [{ fromYear: 1, value: 2 }] },
  recalcMode: "reduce-term",
};

function makePlan(overrides: Partial<WithdrawalPlan> = {}): WithdrawalPlan {
  return {
    status: "OK",
    lines: [
      {
        accountId: "acc",
        withdrawAmount: "1200000000",
        principalUsed: "1200000000",
        lostInterest: "50000000",
        penalty: "0",
        afterMaturity: false,
        remainingAfter: "0",
      },
    ],
    excluded: [],
    totalWithdrawn: "1200000000",
    totalLostInterest: "50000000",
    totalPenalty: "0",
    totalCost: "50000000",
    shortfall: "0",
    ...overrides,
  };
}

describe("computeFinancialImpact — §27 data flow", () => {
  it("purchasePrice 3B, downPayment 1.5B, totalWithdrawn 1.2B ⇒ shortfall 300M, loan 1.8B", () => {
    const plan = makePlan();
    const impact = computeFinancialImpact(
      baseConfig,
      { purchasePrice: "3000000000", downPayment: "1500000000" },
      plan,
    );

    expect(impact.availableCash).toBe("1200000000");
    expect(impact.downPaymentFunded).toBe("1200000000");
    expect(impact.downPaymentShortfall).toBe("300000000");
    expect(impact.loanAmountNeeded).toBe("1800000000");
    expect(impact.withdrawalCost).toBe("50000000");

    const directBaseline = generateBaseline({ ...baseConfig, amount: "1800000000" });
    expect(impact.projectedMonthlyPayment).toBe(directBaseline.rows[0].scheduledPayment);
    expect(impact.projectedTotalInterest).toBe(directBaseline.totals.totalInterest);
  });

  it("availableCash exceeding downPayment ⇒ shortfall clamps to 0, funded caps at downPayment", () => {
    const plan = makePlan({ totalWithdrawn: "2000000000" });
    const impact = computeFinancialImpact(
      baseConfig,
      { purchasePrice: "3000000000", downPayment: "1500000000" },
      plan,
    );

    expect(impact.downPaymentFunded).toBe("1500000000");
    expect(impact.downPaymentShortfall).toBe("0");
    expect(impact.loanAmountNeeded).toBe("1500000000"); // 3B - 1.5B funded
  });

  it("derives savingsRemaining from plan lines when not explicitly provided", () => {
    const plan = makePlan({
      lines: [
        {
          accountId: "acc",
          withdrawAmount: "1200000000",
          principalUsed: "800000000",
          lostInterest: "10000000",
          penalty: "0",
          afterMaturity: false,
          remainingAfter: "200000000", // leftover principal still in the account
        },
      ],
    });
    const impact = computeFinancialImpact(
      baseConfig,
      { purchasePrice: "3000000000", downPayment: "1500000000" },
      plan,
    );

    // funded = min(1.5B, 1.2B) = 1.2B; loanAmountNeeded = 3B - 1.2B = 1.8B
    // netWorth = savingsRemaining(200M) + purchasePrice(3B) - loanAmountNeeded(1.8B) - withdrawalCost(50M)
    expect(impact.netWorth).toBe("1350000000");
  });

  it("deriveTotalSavingsRemaining (M-4): includes accounts the plan never touched", () => {
    const touched: SavingsAccount = {
      id: "touched",
      principal: "1000000000",
      interestRate: 6,
      depositDate: "2026-01-01",
      maturityDate: "2027-01-01",
      interestPayout: "at-maturity",
      autoRenew: false,
      earlyWithdrawalRule: { kind: "lose-all-interest" },
    };
    const untouched: SavingsAccount = { ...touched, id: "untouched", principal: "300000000" };
    const plan = makePlan({
      lines: [
        {
          accountId: "touched",
          withdrawAmount: "800000000",
          principalUsed: "800000000",
          lostInterest: "10000000",
          penalty: "0",
          afterMaturity: false,
          remainingAfter: "200000000", // touched account's leftover principal
        },
      ],
    });

    // Old bug (M-4): summing only `plan.lines[].remainingAfter` would report
    // 200M, silently dropping the untouched account's 300M principal.
    const total = deriveTotalSavingsRemaining([touched, untouched], plan);
    expect(total.toFixed()).toBe("500000000"); // 200M (touched remainder) + 300M (untouched)
  });

  it("respects an explicit savingsRemaining override", () => {
    const plan = makePlan();
    const impact = computeFinancialImpact(
      baseConfig,
      { purchasePrice: "3000000000", downPayment: "1500000000", savingsRemaining: "999" },
      plan,
    );
    // netWorth = 999 + 3B - 1.8B - 50M = 1150000999
    expect(impact.netWorth).toBe("1150000999");
  });
});
