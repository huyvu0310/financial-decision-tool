import { Decimal } from "./decimal-config";
import type { Schedule, Savings } from "./types";
import { div, fromDec, sub, toDec, ZERO } from "./money";

/**
 * Metrics engine (PRD §11, §16, §19).
 * Derives decision metrics from schedules: savings, NPV, IRR, effective interest
 * cost, break-even, and return on early repayment. Pure functions.
 *
 * IRR/NPV cash-flow convention: index = month offset from t0. Outflows negative,
 * inflows positive. The IRR solver runs in plain `number` (rates are inherently
 * approximate); monetary inputs stay Decimal until the solver boundary.
 */

// ----- Savings (baseline vs optimized) -----
export function computeSavings(baseline: Schedule, optimized: Schedule): Savings {
  const interestSaved = sub(
    baseline.totals.totalInterest,
    optimized.totals.totalInterest,
  );
  const penaltyPaid = toDec(optimized.totals.totalPenalty);
  const netSavings = interestSaved.minus(penaltyPaid);
  const monthsReduced = Math.max(
    0,
    baseline.totals.monthCount - optimized.totals.monthCount,
  );
  return {
    interestSaved: fromDec(interestSaved),
    penaltyPaid: fromDec(penaltyPaid),
    netSavings: fromDec(netSavings),
    monthsReduced,
    yearsReduced: Math.round((monthsReduced / 12) * 100) / 100,
  };
}

// ----- NPV (Decimal, monthly cash flows) -----
/** NPV of monthly cash flows discounted at an annual percentage rate. */
export function npv(cashFlows: Decimal[], annualPercentRate: number): Decimal {
  const rm = new Decimal(annualPercentRate).div(100).div(12);
  let acc = ZERO;
  cashFlows.forEach((cf, t) => {
    acc = acc.plus(cf.div(rm.plus(1).pow(t)));
  });
  return acc;
}

// ----- IRR (number solver) -----
function npvAtMonthly(cashFlows: number[], rm: number): number {
  let acc = 0;
  for (let t = 0; t < cashFlows.length; t++) acc += cashFlows[t] / Math.pow(1 + rm, t);
  return acc;
}

/**
 * IRR of a monthly cash-flow stream, returned as an annualized percentage.
 * Brackets a sign change then bisects; never throws — returns converged:false
 * when no root is found (PRD §19 edge cases).
 * Smell #5 (known display-only limitation): the 1%/month bracket scan step could miss a root closer than that to another sign change; acceptable since IRR here is informational, not a decision input.
 */
export function irr(
  cashFlows: Decimal[],
  opts: { annualize?: "effective" | "nominal" } = {},
): { rate: number; converged: boolean } {
  const annualize = opts.annualize ?? "effective";
  const cfs = cashFlows.map((d) => d.toNumber());
  if (cfs.length < 2) return { rate: 0, converged: false };

  const lo = -0.9999;
  const hi = 1.0; // 100%/month upper bound
  let a = lo;
  let b = hi;
  let fa = npvAtMonthly(cfs, a);
  let fb = npvAtMonthly(cfs, b);

  // If endpoints share a sign, scan for a bracket.
  if (fa * fb > 0) {
    let found = false;
    let prev = a;
    let fprev = fa;
    for (let rm = lo + 0.01; rm <= hi; rm += 0.01) {
      const f = npvAtMonthly(cfs, rm);
      if (fprev * f <= 0) {
        a = prev;
        b = rm;
        fa = fprev;
        fb = f;
        found = true;
        break;
      }
      prev = rm;
      fprev = f;
    }
    if (!found) return { rate: 0, converged: false };
  }

  // Bisection
  let mid = a;
  for (let i = 0; i < 200; i++) {
    mid = (a + b) / 2;
    const fm = npvAtMonthly(cfs, mid);
    if (Math.abs(fm) < 1e-6 || (b - a) / 2 < 1e-9) break;
    if (fa * fm < 0) {
      b = mid;
      fb = fm;
    } else {
      a = mid;
      fa = fm;
    }
  }

  // "effective" = EAR (compounds monthly); "nominal" = APR comparable to a
  // bank's quoted annual rate (monthly × 12).
  const annual =
    annualize === "nominal" ? mid * 12 * 100 : (Math.pow(1 + mid, 12) - 1) * 100;
  return { rate: Math.round(annual * 100) / 100, converged: true };
}

/**
 * Effective interest cost (PRD §19): the borrowing cost that equates the
 * disbursed principal (inflow at t0) to the actual stream of payments + penalties.
 * Reported as a NOMINAL annual rate (monthly × 12) so it is directly comparable to
 * a bank's quoted rate — a vanilla loan returns its nominal rate; prepayments and
 * penalties shift it. (Use `irr` directly if you want the effective/EAR figure.)
 */
export function effectiveInterestCost(schedule: Schedule, principal: string): {
  rate: number;
  converged: boolean;
} {
  const cfs: Decimal[] = [toDec(principal)]; // t0: borrower receives principal
  for (const row of schedule.rows) {
    const out = toDec(row.scheduledPayment)
      .plus(toDec(row.extraPayment))
      .plus(toDec(row.penalty));
    cfs.push(out.negated());
  }
  return irr(cfs, { annualize: "nominal" });
}

/**
 * Break-even (PRD §16): the month at which cumulative interest saved overtakes
 * the penalty paid. Also returns the simple monthly interest saved figure.
 * Smell #3 (known display-only limitation): `monthlyInterestSaved` is a snapshot at first divergence, not an amortized average — display-only, do not use in further math.
 */
export function breakEven(
  baseline: Schedule,
  optimized: Schedule,
): { months: number | null; penaltyPaid: Decimal; monthlyInterestSaved: Decimal } {
  const penaltyPaid = toDec(optimized.totals.totalPenalty);

  // Per-month interest reduction at the first month the two streams diverge.
  let monthlyInterestSaved = ZERO;
  const maxLen = Math.max(baseline.rows.length, optimized.rows.length);
  for (let i = 0; i < maxLen; i++) {
    const base = toDec(baseline.rows[i]?.interest ?? "0");
    const opt = toDec(optimized.rows[i]?.interest ?? "0");
    const diff = base.minus(opt);
    if (diff.gt("0.005")) {
      monthlyInterestSaved = diff;
      break;
    }
  }

  if (penaltyPaid.lte(0)) {
    return { months: 0, penaltyPaid, monthlyInterestSaved };
  }

  // Cumulative interest saved crossing the penalty.
  let cumBase = ZERO;
  let cumOpt = ZERO;
  for (let i = 0; i < maxLen; i++) {
    cumBase = cumBase.plus(toDec(baseline.rows[i]?.interest ?? "0"));
    cumOpt = cumOpt.plus(toDec(optimized.rows[i]?.interest ?? "0"));
    if (cumBase.minus(cumOpt).gte(penaltyPaid)) {
      return { months: i + 1, penaltyPaid, monthlyInterestSaved };
    }
  }
  return { months: null, penaltyPaid, monthlyInterestSaved };
}

/** Return on early repayment (PRD §19): interest saved / extra payment, as a ratio. */
export function returnOnEarlyRepayment(
  interestSaved: string,
  extraPayment: string,
): Decimal {
  return div(interestSaved, extraPayment);
}

/**
 * IRR of an early repayment treated as an investment (PRD §19).
 * Cost = total extra + penalty (at t0). Returns = the reduction in scheduled
 * payments over time (baseline minus optimized), which captures both lower
 * interest and earlier payoff.
 */
export function earlyRepaymentIrr(
  baseline: Schedule,
  optimized: Schedule,
): { rate: number; converged: boolean } {
  const cost = toDec(optimized.totals.totalExtra).plus(
    toDec(optimized.totals.totalPenalty),
  );
  if (cost.lte(0)) return { rate: 0, converged: false };

  const maxLen = Math.max(baseline.rows.length, optimized.rows.length);
  const cfs: Decimal[] = [cost.negated()];
  for (let i = 0; i < maxLen; i++) {
    const base = toDec(baseline.rows[i]?.scheduledPayment ?? "0");
    const opt = toDec(optimized.rows[i]?.scheduledPayment ?? "0");
    cfs.push(base.minus(opt));
  }
  return irr(cfs);
}
