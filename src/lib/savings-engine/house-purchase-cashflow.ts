import { toDec, fromDec, clampZero, addMonthsISO, monthsBetween } from "@/lib/loan-engine";
import { Decimal } from "@/lib/loan-engine/decimal-config";
import type { Schedule } from "@/lib/loan-engine";
import { daysBetween, simpleInterest, maturityValue } from "./term-deposit-engine";
import type { SavingsAccount, HousePlanInputs, CashFlowRow, WithdrawalPlan } from "./types";

/**
 * §28 cash-flow + net-worth row builder (F2, F15a) — split out of
 * house-purchase-engine.ts to keep both files under the project's file-size
 * guideline. Pure; no react/next imports.
 *
 * t0 alignment (F2c): row `month` 1's `date` equals `today` itself (i.e. "month
 * 1 = the month of today"); row m's date = today + (m − 1) months. A dated
 * event (purchase, bonus, deposit maturity, salary increase) lands in row m
 * when `monthIndexOf(today, eventDate) === m` — bucketing by CALENDAR MONTH
 * offset from `today`, not exact day, so e.g. a maturity on the 20th and a
 * `today` of the 6th still land in the same monthly row.
 */

/** 1-based row index the ISO date falls into relative to `today` (see t0 doc above). */
export function monthIndexOf(today: string, dateISO: string): number {
  return monthsBetween(today, dateISO) + 1;
}

/** Monthly income including any salary increase already in effect on `dateISO`. */
export function salaryForMonth(inputs: HousePlanInputs, dateISO: string): Decimal {
  const base = toDec(inputs.monthlyIncome);
  const raise = inputs.salaryIncrease;
  if (raise && dateISO >= raise.effectiveDate) return base.plus(toDec(raise.amount));
  return base;
}

/** True when a monthly/quarterly-payout account owes an interim interest
 * payout in this row (simplified: fixed 1- or 3-calendar-month cadence
 * counted from the account's own deposit date — a deliberate KISS
 * approximation; it never affects withdrawal/maturity math elsewhere). */
function isPayoutMonth(account: SavingsAccount, dateISO: string): boolean {
  if (account.interestPayout === "at-maturity") return false;
  const elapsed = monthsBetween(account.depositDate, dateISO);
  if (elapsed <= 0) return false;
  return account.interestPayout === "monthly" ? true : elapsed % 3 === 0;
}

/** Days in the payout window ending at `dateISO` (1 month, or 3 for quarterly). */
function payoutPeriodDays(account: SavingsAccount, dateISO: string): number {
  const monthsBack = account.interestPayout === "quarterly" ? 3 : 1;
  return daysBetween(addMonthsISO(dateISO, -monthsBack), dateISO);
}

/** The account's value AT maturity: full maturity value (principal + accrued
 * interest) for at-maturity payout accounts, or just the remaining principal
 * for periodic-payout accounts (their interest was already paid out along
 * the way). Shared by both the cash-credit branch (non-auto-renew) and the
 * held-deposit branch (auto-renew, M-3) below — same formula either way. */
function rolledValue(account: SavingsAccount): Decimal {
  return account.interestPayout === "at-maturity"
    ? maturityValue(account)
    : toDec(account.principal);
}

/** Sum of a loan schedule's outstanding balance as of `dateISO` (0 before
 * disbursement's first payment falls due, 0 again once fully repaid). */
function outstandingLoanBalance(loanTimeline: Schedule, purchaseDate: string, dateISO: string): Decimal {
  if (dateISO < purchaseDate) return new Decimal(0);
  const rowIndex = monthsBetween(purchaseDate, dateISO);
  if (rowIndex <= 0) {
    // Disbursed, first scheduled payment not yet due.
    return toDec(loanTimeline.rows[0]?.beginningPrincipal ?? "0");
  }
  if (rowIndex > loanTimeline.rows.length) return new Decimal(0); // fully repaid
  return toDec(loanTimeline.rows[rowIndex - 1].endingPrincipal);
}

/** This row's total mortgage cash outflow (scheduled + extra + penalty), 0
 * outside the loan's active window. */
function loanPaymentForRow(loanTimeline: Schedule, purchaseDate: string, dateISO: string): Decimal {
  const rowIndex = monthsBetween(purchaseDate, dateISO);
  if (rowIndex < 1 || rowIndex > loanTimeline.rows.length) return new Decimal(0);
  const row = loanTimeline.rows[rowIndex - 1];
  return toDec(row.scheduledPayment).plus(toDec(row.extraPayment)).plus(toDec(row.penalty));
}

/**
 * Builds the month-by-month §28 ledger. `postWithdrawalAccounts` MUST already
 * reflect the withdrawal plan (F2b — drained accounts dropped, partial lines
 * carrying only their remaining principal) so deposit maturities here never
 * phantom-credit principal that was already withdrawn as cash.
 */
export function buildCashFlowRows(
  inputs: HousePlanInputs,
  withdrawalPlan: WithdrawalPlan,
  loanTimeline: Schedule,
  postWithdrawalAccounts: SavingsAccount[],
  today: string,
): CashFlowRow[] {
  const purchaseMonthIndex = Math.max(1, monthIndexOf(today, inputs.purchaseDate));
  const emergencyReserve = toDec(inputs.monthlyExpenses).times(inputs.emergencyFundMonths ?? 6);
  const bonus = inputs.expectedBonus;

  let openingCash = toDec(inputs.currentCash);
  let portfolioBalance = toDec(inputs.investmentPortfolio?.balance ?? "0");
  const monthlyReturnRate = new Decimal(inputs.investmentPortfolio?.annualReturnPct ?? 0)
    .dividedBy(100)
    .dividedBy(12);

  const rows: CashFlowRow[] = [];

  for (let month = 1; month <= inputs.horizonMonths; month += 1) {
    const date = addMonthsISO(today, month - 1);

    const salary = salaryForMonth(inputs, date);
    const bonusAmt = bonus && monthIndexOf(today, bonus.date) === month ? toDec(bonus.amount) : new Decimal(0);
    const withdrawalProceeds = month === purchaseMonthIndex ? toDec(withdrawalPlan.totalWithdrawn) : new Decimal(0);
    const downPaymentOut = month === purchaseMonthIndex ? toDec(inputs.downPayment) : new Decimal(0);
    const loanPayment = loanPaymentForRow(loanTimeline, inputs.purchaseDate, date);
    const livingExpenses = toDec(inputs.monthlyExpenses);

    let depositMaturities = new Decimal(0);
    let depositInterest = new Decimal(0);
    let heldPrincipal = new Decimal(0);
    for (const account of postWithdrawalAccounts) {
      const maturityMonth = monthIndexOf(today, account.maturityDate);
      if (maturityMonth === month) {
        // F2b: REMAINING principal only — maturityValue() reads it straight
        // off `account.principal`, which is already post-withdrawal.
        // M-3: an auto-renew account rolls over automatically (matches the
        // action text — "đáo hạn và tự động tái tục") — NO cash arrives; its
        // matured value stays HELD as a still-owned deposit (feeds net worth
        // only), never the cash ledger, or `isDeficit`/`feasible` would be
        // overstated by phantom liquidity.
        if (account.autoRenew) {
          heldPrincipal = heldPrincipal.plus(rolledValue(account));
        } else {
          depositMaturities = depositMaturities.plus(rolledValue(account));
        }
        continue;
      }
      if (maturityMonth > month) {
        heldPrincipal = heldPrincipal.plus(toDec(account.principal));
      } else if (account.autoRenew) {
        // Rolled over in an earlier row — keep counting its matured value as
        // a held deposit for the rest of the horizon (flat, no further
        // growth modeled past the first rollover — KISS; this ledger isn't a
        // full multi-term simulator).
        heldPrincipal = heldPrincipal.plus(rolledValue(account));
      }
      if (account.depositDate <= date && date < account.maturityDate && isPayoutMonth(account, date)) {
        depositInterest = depositInterest.plus(
          simpleInterest(toDec(account.principal), account.interestRate, payoutPeriodDays(account, date)),
        );
      }
    }

    const growth = portfolioBalance.times(monthlyReturnRate);
    portfolioBalance = portfolioBalance.plus(growth);

    const closing = openingCash
      .plus(salary)
      .plus(bonusAmt)
      .plus(withdrawalProceeds)
      .plus(depositMaturities)
      .plus(depositInterest)
      .minus(downPaymentOut)
      .minus(loanPayment)
      .minus(livingExpenses);

    const outstandingLoan = outstandingLoanBalance(loanTimeline, inputs.purchaseDate, date);
    // Assets − liabilities; propertyEquity is 0 before purchase (not owned yet).
    const propertyEquity = date < inputs.purchaseDate ? new Decimal(0) : toDec(inputs.purchasePrice).minus(outstandingLoan);
    const netWorth = closing.plus(heldPrincipal).plus(portfolioBalance).plus(propertyEquity);

    rows.push({
      month,
      date,
      opening: fromDec(openingCash),
      salary: fromDec(salary),
      bonus: fromDec(bonusAmt),
      withdrawalProceeds: fromDec(withdrawalProceeds),
      depositMaturities: fromDec(depositMaturities),
      depositInterest: fromDec(depositInterest),
      investmentGrowth: fromDec(growth),
      downPayment: fromDec(downPaymentOut),
      loanPayment: fromDec(loanPayment),
      livingExpenses: fromDec(livingExpenses),
      closing: fromDec(closing),
      netWorth: fromDec(netWorth),
      isDeficit: closing.lessThan(emergencyReserve) || closing.isNegative(),
    });

    openingCash = closing;
  }

  return rows;
}

/** Convenience re-export used by the engine's F8 pre-pass (avoids duplicating
 * the "clamp negative surplus to 0" idiom in two files). */
export function clampedSurplus(income: Decimal, expenses: Decimal): Decimal {
  return clampZero(income.minus(expenses));
}
