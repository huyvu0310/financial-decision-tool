import { describe, it, expect } from "vitest";
import {
  savingsAccountsToCsv,
  withdrawalPlanToCsv,
  strategyComparisonToCsv,
  housePlanCashflowToCsv,
} from "./savings-csv-export";
import type {
  SavingsAccount,
  WithdrawalPlan,
  StrategyComparison,
  HousePurchasePlan,
} from "@/lib/savings-engine";

const account: SavingsAccount = {
  id: "sv-a",
  name: "Sổ VCB",
  bank: "Vietcombank",
  principal: "100000000",
  interestRate: 6,
  depositDate: "2026-01-01",
  maturityDate: "2027-01-01",
  interestPayout: "at-maturity",
  autoRenew: false,
  earlyWithdrawalRule: { kind: "lose-all-interest" },
};

const withdrawalPlan: WithdrawalPlan = {
  status: "OK",
  lines: [
    {
      accountId: "sv-a",
      withdrawAmount: "80000000",
      principalUsed: "80000000",
      lostInterest: "500000",
      penalty: "0",
      afterMaturity: false,
      remainingAfter: "20000000",
    },
  ],
  excluded: [],
  totalWithdrawn: "80000000",
  totalLostInterest: "500000",
  totalPenalty: "0",
  totalCost: "500000",
  shortfall: "0",
};

const strategyComparison: StrategyComparison = {
  strategies: [
    { id: "earliest-maturity", label: "Đáo hạn sớm nhất", plan: withdrawalPlan },
    { id: "lowest-rate", label: "Lãi suất thấp nhất", plan: withdrawalPlan },
  ],
  recommendedId: "earliest-maturity",
};

const housePlan: HousePurchasePlan = {
  cashFlow: [
    {
      month: 1,
      date: "2026-02-01",
      opening: "150000000",
      salary: "40000000",
      bonus: "0",
      withdrawalProceeds: "0",
      depositMaturities: "0",
      depositInterest: "0",
      investmentGrowth: "0",
      downPayment: "0",
      loanPayment: "0",
      livingExpenses: "15000000",
      closing: "175000000",
      netWorth: "275000000",
      isDeficit: false,
    },
  ],
  loanTimeline: { rows: [] } as unknown as HousePurchasePlan["loanTimeline"],
  withdrawalPlan,
  actions: [],
  feasible: true,
  deficitMonths: [],
};

describe("savings-csv-export", () => {
  it("savingsAccountsToCsv emits header + one row per account", () => {
    const csv = savingsAccountsToCsv([account]);
    const lines = csv.split("\n");
    expect(lines[0]).toBe(
      "Name,Bank,Principal,Interest Rate %,Deposit Date,Maturity Date,Payout,Auto Renew,Rule Kind",
    );
    expect(lines.length).toBe(2);
    expect(lines[1]).toBe(
      "Sổ VCB,Vietcombank,100000000,6,2026-01-01,2027-01-01,at-maturity,No,lose-all-interest",
    );
  });

  it("neutralizes a hostile account name (F10 CSV formula injection)", () => {
    const hostile: SavingsAccount = { ...account, name: '=HYPERLINK("http://x","y")' };
    const csv = savingsAccountsToCsv([hostile]);
    const lines = csv.split("\n");
    // The name cell must be prefixed with a leading single-quote so a
    // spreadsheet renders it as inert text instead of executing a formula.
    // The cell also contains commas/quotes, so it is additionally wrapped in
    // a quoted CSV field (RFC 4180) with internal quotes doubled.
    expect(lines[1].startsWith('"\'=HYPERLINK(""http://x"",""y"")"')).toBe(true);
  });

  it("neutralizes a simple hostile name without embedded commas/quotes", () => {
    const hostile: SavingsAccount = { ...account, name: "=cmd|'/c calc'!A1" };
    const csv = savingsAccountsToCsv([hostile]);
    const lines = csv.split("\n");
    expect(lines[1].startsWith("'=cmd")).toBe(true);
  });

  it("keeps a legitimately negative NUMBER cell numeric, not text (M-2)", () => {
    // A strictly-numeric string (optionally negative) cannot be a formula —
    // the shared escaper exempts it from the leading-quote guard so it stays
    // a real number a spreadsheet can sum/chart.
    const negativeRate: SavingsAccount = { ...account, interestRate: -1 as number };
    const csv = savingsAccountsToCsv([negativeRate]);
    const cells = csv.split("\n")[1].split(",");
    expect(cells[3]).toBe("-1");
  });

  it("still guards a hostile pseudo-numeric cell (M-2)", () => {
    // "-2+2+cmd|..." starts with a formula trigger but is NOT a plain
    // number — it must still get the leading-quote guard.
    const hostile: SavingsAccount = { ...account, bank: "-2+2+cmd|'/c calc'!A1" };
    const csv = savingsAccountsToCsv([hostile]);
    const lines = csv.split("\n");
    expect(lines[1]).toContain("'-2+2+cmd");
  });

  it("withdrawalPlanToCsv emits header + one row per line", () => {
    const csv = withdrawalPlanToCsv(withdrawalPlan);
    const lines = csv.split("\n");
    expect(lines[0]).toBe(
      "Account ID,Withdraw Amount,Principal Used,Lost Interest,Penalty,After Maturity,Renewal Warning",
    );
    expect(lines.length).toBe(2);
    expect(lines[1]).toBe("sv-a,80000000,80000000,500000,0,No,");
  });

  it("strategyComparisonToCsv emits header + one row per strategy, marking the recommended one", () => {
    const csv = strategyComparisonToCsv(strategyComparison);
    const lines = csv.split("\n");
    expect(lines[0]).toBe("Strategy,Lost Interest,Penalty,Total Cost,Recommended");
    expect(lines.length).toBe(3);
    expect(lines[1]).toBe("Đáo hạn sớm nhất,500000,0,500000,Yes");
    expect(lines[2]).toBe("Lãi suất thấp nhất,500000,0,500000,No");
  });

  it("housePlanCashflowToCsv emits header + one row per month", () => {
    const csv = housePlanCashflowToCsv(housePlan);
    const lines = csv.split("\n");
    expect(lines[0]).toBe(
      "Month,Date,Opening,Salary,Bonus,Withdrawal Proceeds,Deposit Maturities,Deposit Interest,Investment Growth,Down Payment,Loan Payment,Living Expenses,Closing,Net Worth,Deficit",
    );
    expect(lines.length).toBe(2);
    expect(lines[1]).toBe(
      "1,2026-02-01,150000000,40000000,0,0,0,0,0,0,0,15000000,175000000,275000000,No",
    );
  });
});
