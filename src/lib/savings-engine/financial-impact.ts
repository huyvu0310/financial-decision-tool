import { toDec, fromDec, clampZero, generateBaseline } from "@/lib/loan-engine";
import { Decimal } from "@/lib/loan-engine/decimal-config";
import type { LoanConfig } from "@/lib/loan-engine";
import type {
  WithdrawalPlan,
  FinancialImpact,
  FinancialImpactParams,
  SavingsAccount,
} from "./types";

/**
 * Pure §27 financial-impact engine (F9 — moved here from the UI phase since
 * it is a calculation, not a view). One-way dependency onto loan-engine's
 * `generateBaseline` to preview the mortgage a savings withdrawal plan would
 * leave behind. Never writes to any store; the caller decides whether/when
 * to apply `loanAmountNeeded` into the real loan config.
 */

/** Sum of each line's post-withdrawal remaining principal (display helper). */
function deriveSavingsRemaining(plan: WithdrawalPlan): Decimal {
  return plan.lines.reduce((sum, line) => sum.plus(toDec(line.remainingAfter)), new Decimal(0));
}

/**
 * M-4: full post-plan savings figure across the WHOLE portfolio, not just the
 * accounts the optimizer touched. `deriveSavingsRemaining` above only sums
 * `plan.lines[].remainingAfter` — any account the plan never selected (or
 * excluded, e.g. "not-yet-deposited") contributes 0, so the §27 panel's net
 * worth silently dropped every untouched account's principal. This mirrors
 * `applyWithdrawalPlan`'s logic in house-purchase-engine.ts: touched accounts
 * use their line's `remainingAfter`, everything else keeps its full principal.
 */
export function deriveTotalSavingsRemaining(
  accounts: SavingsAccount[],
  plan: WithdrawalPlan,
): Decimal {
  const remainingById = new Map(plan.lines.map((line) => [line.accountId, line.remainingAfter]));
  return accounts.reduce(
    (sum, account) => sum.plus(toDec(remainingById.get(account.id) ?? account.principal)),
    new Decimal(0),
  );
}

/**
 * §27 data flow:
 * ```
 * availableCash        = plan.totalWithdrawn
 * downPaymentFunded    = min(downPayment, availableCash)
 * downPaymentShortfall = max(0, downPayment − availableCash)
 * loanAmountNeeded     = max(0, purchasePrice − downPaymentFunded)
 * withdrawalCost       = plan.totalCost
 * ```
 * A temporary `LoanConfig` (`{...config, amount: loanAmountNeeded}`) previews
 * the resulting mortgage via `generateBaseline` — pure, no store write.
 */
export function computeFinancialImpact(
  config: LoanConfig,
  params: FinancialImpactParams,
  plan: WithdrawalPlan,
): FinancialImpact {
  const availableCash = toDec(plan.totalWithdrawn);
  const downPayment = toDec(params.downPayment);
  const purchasePrice = toDec(params.purchasePrice);
  const withdrawalCost = toDec(plan.totalCost);

  const downPaymentFunded = downPayment.lessThan(availableCash) ? downPayment : availableCash;
  const downPaymentShortfall = clampZero(downPayment.minus(availableCash));
  const loanAmountNeeded = clampZero(purchasePrice.minus(downPaymentFunded));

  const previewConfig: LoanConfig = { ...config, amount: fromDec(loanAmountNeeded) };
  const baseline = generateBaseline(previewConfig);
  const projectedMonthlyPayment = baseline.rows[0]?.scheduledPayment ?? "0";
  const projectedTotalInterest = baseline.totals.totalInterest;

  const savingsRemaining =
    params.savingsRemaining !== undefined
      ? toDec(params.savingsRemaining)
      : deriveSavingsRemaining(plan);

  const netWorth = savingsRemaining
    .plus(purchasePrice)
    .minus(loanAmountNeeded)
    .minus(withdrawalCost);

  return {
    availableCash: fromDec(availableCash),
    downPaymentFunded: fromDec(downPaymentFunded),
    downPaymentShortfall: fromDec(downPaymentShortfall),
    loanAmountNeeded: fromDec(loanAmountNeeded),
    projectedMonthlyPayment,
    projectedTotalInterest,
    withdrawalCost: fromDec(withdrawalCost),
    netWorth: fromDec(netWorth),
  };
}
