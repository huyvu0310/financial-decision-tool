import { Decimal } from "./decimal-config";
import type { InterestConfig, RateChange } from "./types";
import { parseDate } from "./date";

/**
 * Interest engine (PRD §5).
 * Resolves the effective annual interest rate (% p.a.) for any payment date,
 * supporting: fixed, fixed-then-floating, and a user-maintained base-rate
 * timeline (a step function). Stateless and pure.
 */

/**
 * Resolve the base rate active on `dateISO` from a step-function timeline.
 * Picks the latest entry whose effectiveDate <= date. If the date precedes the
 * first entry (or the timeline is empty), falls back to the earliest entry, or 0.
 */
export function resolveBaseRate(
  timeline: RateChange[] | undefined,
  dateISO: string,
): number {
  if (!timeline || timeline.length === 0) return 0;
  const sorted = [...timeline].sort(
    (a, b) => parseDate(a.effectiveDate).getTime() - parseDate(b.effectiveDate).getTime(),
  );
  const target = parseDate(dateISO).getTime();
  let active = sorted[0].baseRate; // fallback: earliest known rate
  for (const entry of sorted) {
    if (parseDate(entry.effectiveDate).getTime() <= target) {
      active = entry.baseRate;
    } else {
      break;
    }
  }
  return active;
}

/**
 * Effective annual rate (% p.a.) applied on a given payment date.
 * `monthIndex` is 1-based and used to decide the fixed→floating switch.
 */
export function getRateForDate(
  interest: InterestConfig,
  paymentDateISO: string,
  startISO: string,
  monthIndex: number,
): number {
  if (interest.type === "fixed") {
    return interest.fixedRate;
  }

  // fixed-then-floating
  const fixedMonths = interest.fixedMonths ?? 0;
  if (monthIndex <= fixedMonths) {
    return interest.fixedRate;
  }
  const base = resolveBaseRate(interest.baseRateTimeline, paymentDateISO);
  const margin = interest.margin ?? 0;
  return base + margin;
}

/** Convert an annual percentage to a monthly Decimal rate (annual% / 100 / 12). */
export function monthlyRate(annualPercent: number): Decimal {
  return new Decimal(annualPercent).div(100).div(12);
}

/**
 * Returns the 1-based month indices at which the resolved rate changes versus
 * the previous month — used by the UI to highlight rate-change rows (PRD §12).
 * Computed by walking payment dates; cheap helper for callers that already have
 * the schedule dates.
 */
export function rateChangeMonths(
  interest: InterestConfig,
  startISO: string,
  paymentDates: string[],
): Set<number> {
  const changes = new Set<number>();
  let prev: number | null = null;
  paymentDates.forEach((dateISO, i) => {
    const monthIndex = i + 1;
    const rate = getRateForDate(interest, dateISO, startISO, monthIndex);
    if (prev !== null && rate !== prev) changes.add(monthIndex);
    prev = rate;
  });
  return changes;
}
