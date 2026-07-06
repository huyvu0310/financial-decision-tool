import type {
  SavingsAccount,
  WithdrawalPlan,
  StrategyComparison,
  HousePurchasePlan,
} from "@/lib/savings-engine";
import { toCsv } from "./csv-export";

/**
 * CSV export for the savings/house-purchase surfaces (PRD §23–28, phase 6).
 * Pure string builders — reuse the shared, formula-injection-safe `toCsv`
 * from `csv-export.ts` (F10, DRY: single escaper). Values are emitted as raw
 * decimal strings/numbers, no locale formatting, so the CSV round-trips into
 * a spreadsheet cleanly.
 */

/** §23 term-deposit portfolio → CSV. */
export function savingsAccountsToCsv(accounts: SavingsAccount[]): string {
  const headers = [
    "Name",
    "Bank",
    "Principal",
    "Interest Rate %",
    "Deposit Date",
    "Maturity Date",
    "Payout",
    "Auto Renew",
    "Rule Kind",
  ];
  const rows = accounts.map((a) => [
    a.name ?? "",
    a.bank ?? "",
    a.principal,
    a.interestRate,
    a.depositDate,
    a.maturityDate,
    a.interestPayout,
    a.autoRenew ? "Yes" : "No",
    a.earlyWithdrawalRule.kind,
  ]);
  return toCsv(headers, rows);
}

/** §25 withdrawal plan (one strategy's realized per-account lines) → CSV. */
export function withdrawalPlanToCsv(plan: WithdrawalPlan): string {
  const headers = [
    "Account ID",
    "Withdraw Amount",
    "Principal Used",
    "Lost Interest",
    "Penalty",
    "After Maturity",
    "Renewal Warning",
  ];
  const rows = plan.lines.map((l) => [
    l.accountId,
    l.withdrawAmount,
    l.principalUsed,
    l.lostInterest,
    l.penalty,
    l.afterMaturity ? "Yes" : "No",
    l.renewalWarning ?? "",
  ]);
  return toCsv(headers, rows);
}

/** §26 strategy comparison (one row per candidate strategy) → CSV. */
export function strategyComparisonToCsv(comparison: StrategyComparison): string {
  const headers = ["Strategy", "Lost Interest", "Penalty", "Total Cost", "Recommended"];
  const rows = comparison.strategies.map((s) => [
    s.label,
    s.plan.totalLostInterest,
    s.plan.totalPenalty,
    s.plan.totalCost,
    s.id === comparison.recommendedId ? "Yes" : "No",
  ]);
  return toCsv(headers, rows);
}

/** §28 house-purchase monthly cash-flow + net-worth projection → CSV. */
export function housePlanCashflowToCsv(plan: HousePurchasePlan): string {
  const headers = [
    "Month",
    "Date",
    "Opening",
    "Salary",
    "Bonus",
    "Withdrawal Proceeds",
    "Deposit Maturities",
    "Deposit Interest",
    "Investment Growth",
    "Down Payment",
    "Loan Payment",
    "Living Expenses",
    "Closing",
    "Net Worth",
    "Deficit",
  ];
  const rows = plan.cashFlow.map((r) => [
    r.month,
    r.date,
    r.opening,
    r.salary,
    r.bonus,
    r.withdrawalProceeds,
    r.depositMaturities,
    r.depositInterest,
    r.investmentGrowth,
    r.downPayment,
    r.loanPayment,
    r.livingExpenses,
    r.closing,
    r.netWorth,
    r.isDeficit ? "Yes" : "No",
  ]);
  return toCsv(headers, rows);
}
