import { Decimal } from "./decimal-config";
import type { EarlyRepayment } from "./types";
import { addMonthsISO, monthsBetween, parseDate } from "./date";

/**
 * Pure helpers used by `generateSchedule` (loan-engine.ts) — split out to keep
 * that file under the project's file-size guideline.
 */

/** EMI for a balance amortized over `n` months at monthly rate `mRate`. */
export function computeEmi(balance: Decimal, mRate: Decimal, n: number): Decimal {
  if (n <= 0) return balance;
  if (mRate.isZero()) return balance.div(n);
  const factor = mRate.plus(1).pow(n);
  return balance.times(mRate).times(factor).div(factor.minus(1));
}

/** First 1-based payment month on/after an early-repayment date. */
function targetMonth(startISO: string, dateISO: string): number {
  const m = monthsBetween(startISO, dateISO);
  const paymentOnM = parseDate(addMonthsISO(startISO, m));
  const target = paymentOnM.getTime() >= parseDate(dateISO).getTime() ? m : m + 1;
  return Math.max(1, target);
}

/** Group early repayments by their target payment month. */
export function groupExtrasByMonth(
  startISO: string,
  extras: EarlyRepayment[],
): Map<number, EarlyRepayment[]> {
  const map = new Map<number, EarlyRepayment[]>();
  for (const extra of extras) {
    const month = targetMonth(startISO, extra.date);
    const list = map.get(month) ?? [];
    list.push(extra);
    map.set(month, list);
  }
  return map;
}
