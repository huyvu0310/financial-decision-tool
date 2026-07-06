import { toDec, fromDec, clampZero, parseDate } from "@/lib/loan-engine";
import { Decimal } from "@/lib/loan-engine/decimal-config";
import { earlyWithdrawalResult } from "./early-withdrawal-engine";
import type { SavingsAccount, WithdrawalLine, EarlyWithdrawalResult } from "./types";

/**
 * Per-account descriptor + sort comparators feeding the greedy withdrawal
 * optimizer (PRD §25, P3). Internal module — not re-exported from the barrel.
 *
 * F1: `withdrawable` is the rule-aware NET REALIZABLE cash
 * (`earlyWithdrawalResult(account, date, principal).withdrawnCash`), never
 * `principal + term-interest`. Accounts with `withdrawable ≤ 0` are excluded
 * before a descriptor is built so `costPerUnit` can never divide by a
 * zero/negative denominator (NaN guard).
 */
export interface AccountDescriptor {
  account: SavingsAccount;
  /** Full-principal net realizable cash (F1). Always > 0. */
  withdrawable: Decimal;
  /** Account principal. Always > 0 (zero-principal accounts are excluded). */
  principal: Decimal;
  /** Full-withdrawal totalCost / principal, clamped ≥ 0. */
  costPerUnit: Decimal;
  /** Full-withdrawal penalty component (Strategy C, F12). */
  penaltyComponent: Decimal;
  /** `earlyWithdrawalRule.kind === "custom"` — all-or-nothing (F6). */
  isCustom: boolean;
}

export type ExclusionReason = "not-yet-deposited" | "no-cash";
export interface Exclusion {
  accountId: string;
  reason: ExclusionReason;
}

/** Splits `accounts` into fillable descriptors + first-class exclusions (F1, F5). */
export function buildDescriptors(
  accounts: SavingsAccount[],
  requiredDateISO: string,
): { descriptors: AccountDescriptor[]; excluded: Exclusion[] } {
  const descriptors: AccountDescriptor[] = [];
  const excluded: Exclusion[] = [];
  const requiredTime = parseDate(requiredDateISO).getTime();

  for (const account of accounts) {
    // F5: a deposit dated after the required date can't fund it — first-class
    // status, never fed into earlyWithdrawalResult (which would otherwise
    // clamp daysHeld to 0 and misreport a same-day-deposit withdrawal).
    if (parseDate(account.depositDate).getTime() > requiredTime) {
      excluded.push({ accountId: account.id, reason: "not-yet-deposited" });
      continue;
    }

    const principal = toDec(account.principal);
    if (principal.lessThanOrEqualTo(0)) {
      excluded.push({ accountId: account.id, reason: "no-cash" });
      continue;
    }

    const full: EarlyWithdrawalResult = earlyWithdrawalResult(
      account,
      requiredDateISO,
      account.principal,
    );
    const withdrawable = toDec(full.withdrawnCash);
    if (withdrawable.lessThanOrEqualTo(0)) {
      excluded.push({ accountId: account.id, reason: "no-cash" });
      continue;
    }

    descriptors.push({
      account,
      withdrawable,
      principal,
      costPerUnit: clampZero(toDec(full.totalCost).dividedBy(principal)),
      penaltyComponent: clampZero(toDec(full.penalty)),
      isCustom: account.earlyWithdrawalRule.kind === "custom",
    });
  }

  return { descriptors, excluded };
}

/** Chains comparators left-to-right, returning the first non-zero result. */
function combine(
  ...comparators: Array<(a: AccountDescriptor, b: AccountDescriptor) => number>
): (a: AccountDescriptor, b: AccountDescriptor) => number {
  return (a, b) => {
    for (const cmp of comparators) {
      const result = cmp(a, b);
      if (result !== 0) return result;
    }
    return 0;
  };
}

const byCostPerUnit = (a: AccountDescriptor, b: AccountDescriptor): number =>
  a.costPerUnit.cmp(b.costPerUnit);
const byPrincipal = (a: AccountDescriptor, b: AccountDescriptor): number =>
  a.principal.cmp(b.principal);
const byPenalty = (a: AccountDescriptor, b: AccountDescriptor): number =>
  a.penaltyComponent.cmp(b.penaltyComponent);
/** ISO "yyyy-MM-dd" strings compare chronologically as plain strings. */
const byMaturity = (a: AccountDescriptor, b: AccountDescriptor): number =>
  a.account.maturityDate < b.account.maturityDate
    ? -1
    : a.account.maturityDate > b.account.maturityDate
      ? 1
      : 0;
const byTermRate = (a: AccountDescriptor, b: AccountDescriptor): number =>
  a.account.interestRate - b.account.interestRate;

/** Strategy D — minimize economic cost first (PRD §25, "optimal"). */
export const optimalComparator = combine(byCostPerUnit, byMaturity, byTermRate, byPrincipal);
/** Strategy A — drain accounts closest to maturity first. */
export const earliestMaturityComparator = combine(byMaturity, byCostPerUnit);
/** Strategy B — drain lowest contracted-rate accounts first. */
export const lowestRateComparator = combine(byTermRate, byCostPerUnit);
/** Strategy C (F12) — sorts by the PENALTY component, not cost-per-unit;
 * high-penalty accounts are withdrawn LAST. Deliberately distinct from D. */
export const highestPenaltyLastComparator = combine(byPenalty, byMaturity);

/** Builds a {@link WithdrawalLine} from an engine result + the principal used. */
export function buildLine(
  account: SavingsAccount,
  result: EarlyWithdrawalResult,
  principalUsed: Decimal,
): WithdrawalLine {
  return {
    accountId: account.id,
    withdrawAmount: result.withdrawnCash,
    principalUsed: fromDec(principalUsed),
    lostInterest: result.lostInterest,
    penalty: result.penalty,
    afterMaturity: result.afterMaturity,
    ...(result.renewalWarning ? { renewalWarning: result.renewalWarning } : {}),
    remainingAfter: result.remaining ? result.remaining.principal : "0",
  };
}
