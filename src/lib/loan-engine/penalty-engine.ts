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
 * Compute the penalty amount for one early repayment.
 * - percent-of-extra:     extraAmount * rate%
 * - percent-of-remaining: remainingPrincipal * rate%
 * - fixed-fee:            flat value (only applied when within a band that exists)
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
