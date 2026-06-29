import { Decimal } from "./decimal-config";
import type {
  EarlyRepayment,
  LoanConfig,
  Schedule,
  ScheduleRow,
  ScheduleTotals,
} from "./types";
import { clampZero, fromDec, toDec, ZERO } from "./money";
import {
  addMonthsISO,
  loanYearOf,
  monthsBetween,
  parseDate,
} from "./date";
import { getRateForDate, monthlyRate } from "./interest-engine";
import { computePenalty } from "./penalty-engine";

/**
 * Loan engine (PRD §6, §8, §9, §10) — the heart of the app.
 * Generates a month-by-month repayment schedule for EMI and Equal-Principal
 * methods, applies early repayments with penalties, supports floating-rate
 * recalculation, and both recalc modes (reduce-term / reduce-payment). Pure.
 *
 * Payment-date convention: month i (1-based) is paid at startDate + i months;
 * the loan is disbursed at startDate (month 0).
 */

/** EMI for a balance amortized over `n` months at monthly rate `mRate`. */
function computeEmi(balance: Decimal, mRate: Decimal, n: number): Decimal {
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
function groupExtrasByMonth(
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

export function generateSchedule(
  config: LoanConfig,
  extras: EarlyRepayment[] = [],
): Schedule {
  const { interest, penalty, recalcMode, repaymentMethod, startDate } = config;
  const totalMonths = Math.max(1, Math.round(config.termYears * 12));
  const extrasByMonth = groupExtrasByMonth(startDate, extras);

  let balance = toDec(config.amount);
  const original = balance;

  // EMI/principal-step state, recomputed on rate change (and on extra in
  // reduce-payment mode).
  let prevRate: number | null = null;
  let emi = ZERO;
  let principalStep = original.div(totalMonths);

  const rows: ScheduleRow[] = [];
  let totalInterest = ZERO;
  let totalPrincipal = ZERO;
  let totalPayment = ZERO;
  let totalPenalty = ZERO;
  let totalExtra = ZERO;

  for (let month = 1; month <= totalMonths && balance.gt("0.005"); month++) {
    const paymentDate = addMonthsISO(startDate, month);
    const rate = getRateForDate(interest, paymentDate, startDate, month);
    const mRate = monthlyRate(rate);
    const rateChanged = prevRate !== null && rate !== prevRate;
    const isLastScheduled = month === totalMonths;

    const beginningPrincipal = balance;
    const interestAmt = balance.times(mRate);

    // --- scheduled principal & payment per method ---
    let scheduledPrincipal: Decimal;
    let scheduledPayment: Decimal;

    if (repaymentMethod === "emi") {
      if (prevRate === null || rateChanged) {
        const remaining = totalMonths - month + 1;
        emi = computeEmi(balance, mRate, remaining);
      }
      scheduledPrincipal = clampZero(emi.minus(interestAmt));
      if (scheduledPrincipal.gt(balance) || isLastScheduled) {
        scheduledPrincipal = balance;
        scheduledPayment = balance.plus(interestAmt);
      } else {
        scheduledPayment = emi;
      }
    } else {
      // equal-principal
      scheduledPrincipal = isLastScheduled
        ? balance
        : Decimal.min(principalStep, balance);
      scheduledPayment = scheduledPrincipal.plus(interestAmt);
    }

    const balanceAfterScheduled = clampZero(balance.minus(scheduledPrincipal));

    // --- early repayments dated this month (PRD §9) ---
    let extraApplied = ZERO;
    let penaltyAmt = ZERO;
    const monthExtras = extrasByMonth.get(month);
    if (monthExtras && balanceAfterScheduled.gt(0)) {
      const loanYear = loanYearOf(startDate, paymentDate);
      let remaining = balanceAfterScheduled;
      for (const extra of monthExtras) {
        const want = toDec(extra.amount);
        const applied = Decimal.min(want, remaining);
        if (applied.lte(0)) continue;
        penaltyAmt = penaltyAmt.plus(
          computePenalty(penalty, loanYear, applied, remaining),
        );
        remaining = remaining.minus(applied);
        extraApplied = extraApplied.plus(applied);
      }
    }

    const endingPrincipal = clampZero(balanceAfterScheduled.minus(extraApplied));

    // --- recalculation after an extra payment (PRD §10) ---
    if (extraApplied.gt(0) && recalcMode === "reduce-payment" && !isLastScheduled) {
      const remainingAfter = totalMonths - month;
      if (remainingAfter > 0) {
        if (repaymentMethod === "emi") {
          emi = computeEmi(endingPrincipal, mRate, remainingAfter);
        } else {
          principalStep = endingPrincipal.div(remainingAfter);
        }
      }
    }
    // reduce-term: keep emi/principalStep → loan finishes earlier.

    const completed = endingPrincipal.lte("0.005");

    rows.push({
      month,
      paymentDate,
      beginningPrincipal: fromDec(beginningPrincipal),
      interestRate: rate,
      interest: fromDec(interestAmt),
      principal: fromDec(scheduledPrincipal),
      scheduledPayment: fromDec(scheduledPayment),
      extraPayment: fromDec(extraApplied),
      penalty: fromDec(penaltyAmt),
      endingPrincipal: fromDec(completed ? ZERO : endingPrincipal),
      flags: {
        rateChange: rateChanged || undefined,
        extraPayment: extraApplied.gt(0) || undefined,
        completed: completed || undefined,
      },
    });

    totalInterest = totalInterest.plus(interestAmt);
    totalPrincipal = totalPrincipal.plus(scheduledPrincipal).plus(extraApplied);
    totalPayment = totalPayment.plus(scheduledPayment).plus(extraApplied);
    totalPenalty = totalPenalty.plus(penaltyAmt);
    totalExtra = totalExtra.plus(extraApplied);

    balance = completed ? ZERO : endingPrincipal;
    prevRate = rate;
  }

  const totals: ScheduleTotals = {
    totalInterest: fromDec(totalInterest),
    totalPrincipal: fromDec(totalPrincipal),
    totalPayment: fromDec(totalPayment),
    totalPenalty: fromDec(totalPenalty),
    totalExtra: fromDec(totalExtra),
    loanEndDate: rows.length ? rows[rows.length - 1].paymentDate : startDate,
    monthCount: rows.length,
  };

  return { rows, totals };
}

/** Baseline schedule with no early repayments — for original-vs-optimized (PRD §11). */
export function generateBaseline(config: LoanConfig): Schedule {
  return generateSchedule(config, []);
}

export { computeEmi };
