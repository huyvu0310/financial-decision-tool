import { toDec, fromDec, clampZero } from "@/lib/loan-engine";
import { Decimal } from "@/lib/loan-engine/decimal-config";
import { daysBetween, fullTermDays, simpleInterest } from "./term-deposit-engine";
import type { SavingsAccount, EarlyWithdrawalResult } from "./types";

/**
 * Early-withdrawal recalculation (Circular 04/2022 Method A — full-period
 * recalc at the demand rate). See research §2 and plan decisions.
 *
 * F5: NEVER throws on withdraw-before-deposit — `daysBetween` already clamps
 * negative day-counts to 0 (that is a legitimate future-dated planning state;
 * the optimizer, P3, marks such accounts NOT_YET_DEPOSITED). Throws are
 * reserved for true programmer error, never for temporal user input.
 */

const DEFAULT_DEMAND_RATE_PCT = 0.2;
const RENEWAL_WARNING =
  "Giả định tái tục cùng lãi suất; chi phí thực tế có thể cao hơn.";

/** Clamp a requested withdrawal amount into `[0, principal]`. */
function clampWithdrawAmount(amount: Decimal, principal: Decimal): Decimal {
  if (amount.isNegative()) return new Decimal(0);
  return amount.greaterThan(principal) ? principal : amount;
}

/** Full withdrawal (Pw === principal) ⇒ null; otherwise a reduced-principal clone. */
function buildRemainingAccount(
  account: SavingsAccount,
  withdrawn: Decimal,
  principal: Decimal,
): SavingsAccount | null {
  if (withdrawn.greaterThanOrEqualTo(principal)) return null;
  return { ...account, principal: fromDec(principal.minus(withdrawn)) };
}

interface ResultInputs {
  withdrawnCash: Decimal;
  lostInterest: Decimal;
  penalty: Decimal;
  remaining: SavingsAccount | null;
  afterMaturity: boolean;
  renewalWarning?: string;
}

function buildResult(inputs: ResultInputs): EarlyWithdrawalResult {
  // Defense-in-depth: clamp cash ≥ 0 even if an upstream (e.g. bad `custom`
  // lostInterest) value would otherwise push it negative.
  const cash = clampZero(inputs.withdrawnCash);
  return {
    withdrawnCash: fromDec(cash),
    lostInterest: fromDec(inputs.lostInterest),
    penalty: fromDec(inputs.penalty),
    totalCost: fromDec(inputs.lostInterest.plus(inputs.penalty)),
    remaining: inputs.remaining,
    afterMaturity: inputs.afterMaturity,
    ...(inputs.renewalWarning ? { renewalWarning: inputs.renewalWarning } : {}),
  };
}

/**
 * Compute the economic result of withdrawing `amountStr` (default: full
 * principal) from `account` on `withdrawISO`.
 */
export function earlyWithdrawalResult(
  account: SavingsAccount,
  withdrawISO: string,
  amountStr?: string,
): EarlyWithdrawalResult {
  const principal = toDec(account.principal);
  const requested = amountStr === undefined ? principal : toDec(amountStr);
  const Pw = clampWithdrawAmount(requested, principal);

  const daysHeld = daysBetween(account.depositDate, withdrawISO);
  const termDays = fullTermDays(account);
  const afterMaturity = daysHeld >= termDays;
  const remaining = buildRemainingAccount(account, Pw, principal);
  const demandRate = account.earlyWithdrawalRule.demandRate ?? DEFAULT_DEMAND_RATE_PCT;

  if (afterMaturity) {
    const fullTermInterest = simpleInterest(Pw, account.interestRate, termDays);

    if (!account.autoRenew) {
      // F7: zero-cost ONLY for non-auto-renew accounts withdrawn on/after maturity.
      return buildResult({
        withdrawnCash: Pw.plus(fullTermInterest),
        lostInterest: new Decimal(0),
        penalty: new Decimal(0),
        remaining,
        afterMaturity: true,
      });
    }

    // F7 auto-renew past maturity: simplified same-rate renewal period,
    // withdrawn early from the fresh term → priced at (term − demand) rate.
    // Cash model: value as if the renewal period were also held at the full
    // term rate, minus the cost of exiting it early (never scored as free).
    const renewalDays = daysHeld - termDays;
    const hypotheticalRenewalInterest = simpleInterest(Pw, account.interestRate, renewalDays);
    // L-2: clamp the rate spread at 0 — when `demandRate > interestRate` (an
    // account whose demand rate happens to exceed its term rate) the raw
    // spread goes negative, which would price the "renewal cost" as negative
    // (i.e. a bonus), an economically meaningless result. A zero-cost floor
    // is the correct worst-case-for-the-bank clamp here.
    const renewalCost = simpleInterest(Pw, Math.max(0, account.interestRate - demandRate), renewalDays);
    return buildResult({
      withdrawnCash: Pw.plus(fullTermInterest).plus(hypotheticalRenewalInterest).minus(renewalCost),
      lostInterest: renewalCost,
      penalty: new Decimal(0),
      remaining,
      afterMaturity: true,
      renewalWarning: RENEWAL_WARNING,
    });
  }

  // Before maturity — dispatch by rule kind.
  const rule = account.earlyWithdrawalRule;
  switch (rule.kind) {
    case "lose-all-interest": {
      const lostInterest = simpleInterest(Pw, account.interestRate, daysHeld);
      return buildResult({
        withdrawnCash: Pw,
        lostInterest,
        penalty: new Decimal(0),
        remaining,
        afterMaturity: false,
      });
    }
    case "demand-interest": {
      const demandInterest = simpleInterest(Pw, demandRate, daysHeld);
      const termInterest = simpleInterest(Pw, account.interestRate, daysHeld);
      return buildResult({
        withdrawnCash: Pw.plus(demandInterest),
        lostInterest: termInterest.minus(demandInterest),
        penalty: new Decimal(0),
        remaining,
        afterMaturity: false,
      });
    }
    case "fixed-penalty": {
      const accrued = simpleInterest(Pw, account.interestRate, daysHeld);
      const penalty = Pw.times(rule.fixedPenaltyPercent ?? 0).dividedBy(100);
      // "principal + accrued − penalty" cash formula (bank-convention choice,
      // documented per plan); lostInterest mirrors penalty for this rule kind.
      return buildResult({
        withdrawnCash: Pw.plus(accrued).minus(penalty),
        lostInterest: penalty,
        penalty,
        remaining,
        afterMaturity: false,
      });
    }
    case "custom":
    default: {
      // Non-linear absolute amount — P3's optimizer treats these accounts as
      // all-or-nothing to preserve greedy correctness; the engine itself just
      // applies the value and clamps cash ≥ 0 defensively.
      const lostInterest = toDec(rule.customLostInterest);
      return buildResult({
        withdrawnCash: Pw.minus(lostInterest),
        lostInterest,
        penalty: new Decimal(0),
        remaining,
        afterMaturity: false,
      });
    }
  }
}
