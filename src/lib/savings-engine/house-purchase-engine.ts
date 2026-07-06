import { toDec, fromDec, clampZero, generateSchedule, monthsBetween, addMonthsISO, toISODate } from "@/lib/loan-engine";
import type { LoanConfig, PenaltyConfig, EarlyRepayment, Schedule } from "@/lib/loan-engine";
import { Decimal } from "@/lib/loan-engine/decimal-config";
import { optimizeWithdrawals } from "./withdrawal-optimizer";
import { computeFinancialImpact } from "./financial-impact";
import { buildCashFlowRows, monthIndexOf, salaryForMonth, clampedSurplus } from "./house-purchase-cashflow";
import type {
  SavingsAccount,
  HousePlanInputs,
  HousePurchasePlan,
  RecommendedAction,
  WithdrawalPlan,
} from "./types";

/**
 * §28 House Purchase Planner (F2/F8/F9/F15) — orchestrates existing pure
 * primitives (`optimizeWithdrawals`, `computeFinancialImpact`,
 * `generateSchedule`, `buildCashFlowRows`) into one month-by-month plan.
 * Pure; no react/next imports. `today`/`penalty` are explicit parameters
 * (never `new Date()` internally) so the engine stays deterministic and
 * testable, matching the rest of this package's convention.
 */

/** Applies a withdrawal plan's lines to `accounts` (F2b): each line's
 * `remainingAfter` replaces the account's principal; fully-drained accounts
 * (remaining ≤ 0) are dropped so they never phantom-credit a later maturity. */
function applyWithdrawalPlan(accounts: SavingsAccount[], plan: WithdrawalPlan): SavingsAccount[] {
  const remainingById = new Map(plan.lines.map((line) => [line.accountId, line.remainingAfter]));
  const next: SavingsAccount[] = [];
  for (const account of accounts) {
    const remaining = remainingById.get(account.id);
    if (remaining === undefined) {
      next.push(account); // untouched (excluded or never selected)
      continue;
    }
    if (toDec(remaining).lessThanOrEqualTo(0)) continue; // fully drained
    next.push({ ...account, principal: remaining });
  }
  return next;
}

/**
 * F8 pre-pass: cash the household will already have on hand BY the purchase
 * month, from currentCash plus every pre-purchase month's (salary − expenses)
 * surplus plus a bonus that lands before the purchase month. Only the
 * SHORTFALL below `downPayment` should ever be pulled from savings — a
 * cash-rich household must not have deposits broken needlessly.
 */
function projectedCashAtPurchase(
  inputs: HousePlanInputs,
  today: string,
  purchaseMonthIndex: number,
): Decimal {
  let projected = toDec(inputs.currentCash);
  for (let month = 1; month < purchaseMonthIndex; month += 1) {
    const date = addMonthsISO(today, month - 1);
    projected = projected.plus(clampedSurplus(salaryForMonth(inputs, date), toDec(inputs.monthlyExpenses)));
  }
  const bonus = inputs.expectedBonus;
  if (bonus && monthIndexOf(today, bonus.date) < purchaseMonthIndex) {
    projected = projected.plus(toDec(bonus.amount));
  }
  return projected;
}

/** Maps §28 mortgage inputs to a full `LoanConfig` (F15c — pinned mapping).
 * `penalty` REUSES the store's configured bank penalty rules (validated
 * decision): the house mortgage IS the loan being planned, so a bonus
 * prepayment's penalty here must match the Dashboard for the same loan. */
function buildMortgageConfig(inputs: HousePlanInputs, penalty: PenaltyConfig, amount: string): LoanConfig {
  return {
    amount,
    startDate: inputs.purchaseDate,
    termYears: inputs.mortgage.termYears,
    repaymentMethod: inputs.mortgage.repaymentMethod,
    currency: "VND",
    interest: { type: "fixed", fixedRate: inputs.mortgage.interestRate },
    penalty,
    recalcMode: "reduce-term",
  };
}

/**
 * F15b: decide whether a post-purchase bonus should be wired into the loan
 * schedule as an early repayment. A pre-purchase bonus is NEVER wired here —
 * it already reduced `amountFromSavings` in the F8 pre-pass, so reusing it as
 * a mortgage prepayment would double-count it. "Beneficial" is a documented
 * heuristic (full NPV break-even is out of scope, YAGNI): any post-purchase
 * bonus applied to a still-active reduce-term loan saves multi-year interest
 * that in practice outweighs a one-time penalty band; we additionally require
 * the household to have non-negative cash surplus that month BEFORE the
 * bonus, else the bonus is needed for living expenses, not debt paydown.
 */
function decideBonusWiring(inputs: HousePlanInputs, baseline: Schedule): EarlyRepayment | null {
  const bonus = inputs.expectedBonus;
  if (!bonus || toDec(bonus.amount).lessThanOrEqualTo(0)) return null;
  if (bonus.date < inputs.purchaseDate) return null;

  const rowIndex = monthsBetween(inputs.purchaseDate, bonus.date);
  if (rowIndex < 1 || rowIndex > baseline.rows.length) return null;
  const row = baseline.rows[rowIndex - 1];
  if (toDec(row.beginningPrincipal).lessThanOrEqualTo(0)) return null;

  const surplus = salaryForMonth(inputs, bonus.date)
    .minus(toDec(inputs.monthlyExpenses))
    .minus(toDec(row.scheduledPayment));
  if (surplus.isNegative()) return null;

  return { id: "bonus-prepayment", date: bonus.date, amount: bonus.amount };
}

/** Dated, derived-only recommended actions (never fabricated — F15b). */
function buildActions(
  inputs: HousePlanInputs,
  withdrawalPlan: WithdrawalPlan,
  postWithdrawalAccounts: SavingsAccount[],
  wiredBonus: EarlyRepayment | null,
  today: string,
): RecommendedAction[] {
  const actions: RecommendedAction[] = [];

  for (const line of withdrawalPlan.lines) {
    actions.push({
      date: inputs.purchaseDate,
      action: `Rút ${line.withdrawAmount} từ sổ tiết kiệm "${line.accountId}" để thanh toán trả trước nhà.`,
    });
  }

  if (wiredBonus) {
    actions.push({
      date: wiredBonus.date,
      action: `Dùng khoản thưởng ${wiredBonus.amount} để trả nợ gốc trước hạn cho khoản vay mua nhà.`,
    });
  }

  const horizonEnd = addMonthsISO(today, inputs.horizonMonths - 1);
  for (const account of postWithdrawalAccounts) {
    if (account.maturityDate < today || account.maturityDate > horizonEnd) continue;
    actions.push({
      date: account.maturityDate,
      action: account.autoRenew
        ? `Sổ tiết kiệm "${account.id}" đáo hạn và tự động tái tục.`
        : `Sổ tiết kiệm "${account.id}" đáo hạn — cân nhắc tái đầu tư hoặc bổ sung tiền mặt.`,
    });
  }

  return actions.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * Plans an entire house purchase (PRD §28). `penalty` is passed explicitly
 * (from the store's `config.penalty`) so this engine stays pure while still
 * matching the Dashboard's configured bank penalty for the same loan (F15c).
 * `today` defaults to the real current date but is overridable for tests.
 */
export function planHousePurchase(
  inputs: HousePlanInputs,
  accounts: SavingsAccount[],
  penalty: PenaltyConfig,
  today: string = toISODate(new Date()),
): HousePurchasePlan {
  const purchaseMonthIndex = Math.max(1, monthIndexOf(today, inputs.purchaseDate));

  // F8: only the shortfall below downPayment (after projected cash) is pulled from savings.
  const projectedCash = projectedCashAtPurchase(inputs, today, purchaseMonthIndex);
  const amountFromSavings = clampZero(toDec(inputs.downPayment).minus(projectedCash));
  const withdrawalPlan = optimizeWithdrawals(accounts, fromDec(amountFromSavings), inputs.purchaseDate);
  const postWithdrawalAccounts = applyWithdrawalPlan(accounts, withdrawalPlan); // F2b

  // F9 explicit step: bridge `totalWithdrawn` to include the projected-cash
  // contribution so computeFinancialImpact's `min(downPayment, availableCash)`
  // correctly reflects the FULL funding mix (cash + withdrawal), not just the
  // withdrawal leg — otherwise the resulting loan would be overstated by the
  // cash portion whenever the household funds part of the down payment itself.
  const totalAvailable = projectedCash.plus(toDec(withdrawalPlan.totalWithdrawn));
  const savingsRemaining = fromDec(
    postWithdrawalAccounts.reduce((sum, a) => sum.plus(toDec(a.principal)), new Decimal(0)),
  );
  const impact = computeFinancialImpact(
    buildMortgageConfig(inputs, penalty, "0"),
    { purchasePrice: inputs.purchasePrice, downPayment: inputs.downPayment, savingsRemaining },
    { ...withdrawalPlan, totalWithdrawn: fromDec(totalAvailable) },
  );
  const loanAmount = impact.loanAmountNeeded;

  const mortgageConfig = buildMortgageConfig(inputs, penalty, loanAmount);
  const baselineSchedule = generateSchedule(mortgageConfig);
  const wiredBonus = decideBonusWiring(inputs, baselineSchedule); // F15b
  const loanTimeline = wiredBonus ? generateSchedule(mortgageConfig, [wiredBonus]) : baselineSchedule;

  const cashFlow = buildCashFlowRows(inputs, withdrawalPlan, loanTimeline, postWithdrawalAccounts, today);
  const actions = buildActions(inputs, withdrawalPlan, postWithdrawalAccounts, wiredBonus, today);
  const deficitMonths = cashFlow.filter((row) => row.isDeficit).map((row) => row.month);
  const feasible = deficitMonths.length === 0 && withdrawalPlan.status === "OK";

  return { cashFlow, loanTimeline, withdrawalPlan, actions, feasible, deficitMonths };
}
