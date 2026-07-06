import type { LoanConfig, PenaltyRule, Schedule } from "./types";
import { toDec } from "./money";
import { addMonthsISO, monthsBetween } from "./date";
import { breakEven, computeSavings } from "./metrics-engine";

/**
 * Recommendation engine (PRD §17).
 * Split out of `scenario-engine.ts` to keep that file under the project's
 * file-size guideline — this hosts only the early-repayment recommendation
 * logic (net savings, break-even, and the penalty-period gap fix below). Pure.
 */
export interface Recommendation {
  recommended: boolean;
  headline: string;
  reasons: string[];
}

/**
 * Resolve the last loan year in which a penalty applies: the highest
 * `toYear` among rules with a positive value, or `Infinity` for an
 * open-ended band (no `toYear`). Returns null if no rule charges a penalty.
 */
function resolveLastPenaltyYear(rules: PenaltyRule[]): number | null {
  let last: number | null = null;
  for (const rule of rules) {
    if (rule.value <= 0) continue;
    const to = rule.toYear ?? Infinity;
    if (last === null || to > last) last = to;
  }
  return last;
}

/**
 * Generate an early-repayment recommendation from a baseline/optimized pair.
 * Recommends when net savings are positive AND a break-even point exists; flags
 * "penalty too high / break-even too far" otherwise.
 *
 * §17 gap fix: even with a positive break-even, if reaching it takes longer
 * than simply waiting out the remaining penalty-bearing period (measured from
 * the first applied extra payment to the end of the last penalty band), the
 * borrower could have avoided the penalty altogether by waiting — flag this
 * explicitly and flip the recommendation to negative.
 */
export function recommendEarlyRepayment(
  baseline: Schedule,
  optimized: Schedule,
  config: LoanConfig,
): Recommendation {
  const savings = computeSavings(baseline, optimized);
  const be = breakEven(baseline, optimized);
  const netSavings = toDec(savings.netSavings);
  const penaltyPaid = toDec(savings.penaltyPaid);

  const reasons = [
    `Phí phạt đã trả: ${savings.penaltyPaid}`,
    `Lãi tiết kiệm được: ${savings.interestSaved}`,
    `Tiết kiệm ròng: ${savings.netSavings}`,
    be.months !== null ? `Điểm hòa vốn: ${be.months} tháng` : `Điểm hòa vốn: không bao giờ`,
    `Rút ngắn khoản vay ${savings.monthsReduced} tháng`,
  ];

  let recommended = netSavings.gt(0) && be.months !== null;
  let penaltyPeriodExceeded = false;

  if (be.months !== null) {
    const lastPenaltyYear = resolveLastPenaltyYear(config.penalty.rules);
    if (lastPenaltyYear !== null && Number.isFinite(lastPenaltyYear)) {
      const firstExtraRow = optimized.rows.find((r) => toDec(r.extraPayment).gt(0));
      if (firstExtraRow) {
        const penaltyEndDate = addMonthsISO(config.startDate, lastPenaltyYear * 12);
        const remainingPenaltyMonths = Math.max(
          0,
          monthsBetween(firstExtraRow.paymentDate, penaltyEndDate),
        );
        // M-1 fix: `be.months` (from `breakEven`) is an ABSOLUTE month index
        // from the loan's start, but `remainingPenaltyMonths` above is
        // measured RELATIVE to the first extra payment's date — comparing
        // them directly mixed reference frames and was biased by exactly the
        // first-extra month (over-flagging "not recommended" the later the
        // first extra fell). Convert `be.months` into the same relative
        // frame before comparing.
        const monthsToFirstExtra = monthsBetween(config.startDate, firstExtraRow.paymentDate);
        const breakEvenFromFirstExtra = be.months - monthsToFirstExtra;
        if (breakEvenFromFirstExtra > remainingPenaltyMonths) {
          recommended = false;
          penaltyPeriodExceeded = true;
        }
      }
    }
  }

  if (penaltyPeriodExceeded) {
    reasons.push("Điểm hòa vốn vượt quá thời gian còn lại của kỳ phạt");
  }

  return {
    recommended,
    headline: recommended
      ? "Nên trả nợ trước hạn."
      : penaltyPeriodExceeded
        ? "KHÔNG nên trả nợ trước hạn. Điểm hòa vốn vượt quá thời gian còn lại của kỳ phạt."
        : penaltyPaid.gt(0) && netSavings.lte(0)
          ? "KHÔNG nên trả nợ trước hạn. Phí phạt vượt quá lãi tiết kiệm được."
          : "KHÔNG nên trả nợ trước hạn.",
    reasons,
  };
}
