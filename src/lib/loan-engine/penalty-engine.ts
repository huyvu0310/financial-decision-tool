import { Decimal } from "./decimal-config";
import type { PenaltyConfig, PenaltyRule } from "./types";
import { mul, toDec } from "./money";

/**
 * Penalty engine (PRD §7).
 * Computes the prepayment penalty for an early repayment given the loan year it
 * falls in, the penalty type, and the relevant amounts. Pure.
 */

/**
 * Resolve the penalty rule value for a 1-based loan year.
 * A rule covers [fromYear, toYear]; toYear omitted = open-ended ("Year N+").
 * No matching band → 0.
 */
export function resolvePenaltyRate(rules: PenaltyRule[], loanYear: number): number {
  for (const rule of rules) {
    const from = rule.fromYear;
    const to = rule.toYear ?? Infinity;
    if (loanYear >= from && loanYear <= to) return rule.value;
  }
  return 0;
}

/**
 * Compute the penalty amount for one early-repayment EVENT.
 * - percent-of-extra:     extraAmount * rate% — accumulated per-event by the
 *   caller when several extras land in the same month (correct: each extra's
 *   own amount is its own penalty base).
 * - percent-of-remaining: remainingPrincipal * rate% — accumulated per-event
 *   by the caller (each extra sees the balance remaining after prior extras
 *   that same month).
 * - fixed-fee: flat value. The CALLER (`loan-engine.ts`) is responsible for
 *   invoking this ONCE per month with the month's aggregate extraAmount for
 *   fixed-fee penalties — a flat bank fee is charged per prepayment EVENT
 *   (i.e. per month it occurs), not per line-item extra within that month.
 */
export function computePenalty(
  penalty: PenaltyConfig,
  loanYear: number,
  extraAmount: Decimal,
  remainingPrincipal: Decimal,
): Decimal {
  const value = resolvePenaltyRate(penalty.rules, loanYear);
  if (value <= 0) return new Decimal(0);

  switch (penalty.type) {
    case "percent-of-extra":
      return mul(extraAmount, toDec(value).div(100));
    case "percent-of-remaining":
      return mul(remainingPrincipal, toDec(value).div(100));
    case "fixed-fee":
      return toDec(value);
    default:
      return new Decimal(0);
  }
}
