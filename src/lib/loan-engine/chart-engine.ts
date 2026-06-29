import type { Schedule } from "./types";
import { toDec } from "./money";
import { formatMonthYear } from "./date";

/**
 * Chart engine (PRD §13).
 * Pure transforms from schedules to Recharts-ready datasets. Decimal/string
 * money is converted to `number` here (the only place it's safe to lose
 * precision — for pixels, not for math).
 */

const num = (s: string | undefined): number => toDec(s ?? "0").toNumber();

export interface PrincipalPoint {
  month: number;
  label: string;
  original: number;
  optimized: number | null;
}

/** Remaining principal: original vs optimized line (PRD §13). */
export function remainingPrincipalSeries(
  baseline: Schedule,
  optimized: Schedule,
): PrincipalPoint[] {
  const len = Math.max(baseline.rows.length, optimized.rows.length);
  const points: PrincipalPoint[] = [];
  for (let i = 0; i < len; i++) {
    const b = baseline.rows[i];
    const o = optimized.rows[i];
    points.push({
      month: i + 1,
      label: formatMonthYear((b ?? o).paymentDate),
      original: num(b?.endingPrincipal),
      optimized: o ? num(o.endingPrincipal) : 0,
    });
  }
  return points;
}

export interface YearInterestPoint {
  year: number;
  interest: number;
}

/** Interest paid grouped by loan year (PRD §13). */
export function interestPaidYearly(schedule: Schedule): YearInterestPoint[] {
  const byYear = new Map<number, number>();
  for (const row of schedule.rows) {
    const year = Math.ceil(row.month / 12);
    byYear.set(year, (byYear.get(year) ?? 0) + num(row.interest));
  }
  return [...byYear.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, interest]) => ({ year, interest: Math.round(interest) }));
}

export interface CashFlowPoint {
  month: number;
  label: string;
  scheduled: number;
  extra: number;
  penalty: number;
}

/** Monthly cash flow: scheduled + extra + penalty (PRD §13). */
export function cashFlowMonthly(schedule: Schedule): CashFlowPoint[] {
  return schedule.rows.map((row) => ({
    month: row.month,
    label: formatMonthYear(row.paymentDate),
    scheduled: num(row.scheduledPayment),
    extra: num(row.extraPayment),
    penalty: num(row.penalty),
  }));
}

export interface CompositionPoint {
  month: number;
  label: string;
  interest: number;
  principal: number;
}

/** Interest vs principal composition, stacked (PRD §13). */
export function interestVsPrincipal(schedule: Schedule): CompositionPoint[] {
  return schedule.rows.map((row) => ({
    month: row.month,
    label: formatMonthYear(row.paymentDate),
    interest: num(row.interest),
    principal: num(row.principal),
  }));
}
