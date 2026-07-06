import { useMemo } from "react";
import {
  generateBaseline,
  generateSchedule,
  computeSavings,
  breakEven,
  recommendEarlyRepayment,
  effectiveInterestCost,
  earlyRepaymentIrr,
  returnOnEarlyRepayment,
  npv,
  toDec,
  type Schedule,
  type Savings,
} from "@/lib/loan-engine";
import type { Decimal } from "decimal.js";
import { useLoanStore } from "./use-loan-store";

/**
 * Derived view layer (PRD §11). Recomputes schedules and metrics from store
 * inputs via useMemo — nothing here is persisted. UI components read these
 * instead of touching the engine directly.
 */
export interface AdvancedMetrics {
  effectiveInterestCost: ReturnType<typeof effectiveInterestCost>;
  earlyRepaymentIrr: ReturnType<typeof earlyRepaymentIrr>;
  returnOnEarlyRepayment: Decimal;
  npv: Decimal;
}

export interface DerivedLoan {
  baseline: Schedule;
  optimized: Schedule;
  savings: Savings;
  breakEven: ReturnType<typeof breakEven>;
  recommendation: ReturnType<typeof recommendEarlyRepayment>;
  advancedMetrics: AdvancedMetrics;
}

export function useDerivedLoan(): DerivedLoan {
  const config = useLoanStore((s) => s.config);
  const extras = useLoanStore((s) => s.extras);
  const investmentParams = useLoanStore((s) => s.investmentParams);

  return useMemo(() => {
    const baseline = generateBaseline(config);
    const optimized = generateSchedule(config, extras);
    const savings = computeSavings(baseline, optimized);

    // §19 Advanced Metrics — NPV of the optimized loan's actual cash-out
    // stream (scheduled + extra + penalty, per month), discounted at the
    // user's investment expected-return rate (their opportunity cost of capital).
    const optimizedCashFlows = optimized.rows.map((r) =>
      toDec(r.scheduledPayment).plus(toDec(r.extraPayment)).plus(toDec(r.penalty)).negated(),
    );

    return {
      baseline,
      optimized,
      savings,
      breakEven: breakEven(baseline, optimized),
      recommendation: recommendEarlyRepayment(baseline, optimized, config),
      advancedMetrics: {
        effectiveInterestCost: effectiveInterestCost(optimized, config.amount),
        earlyRepaymentIrr: earlyRepaymentIrr(baseline, optimized),
        returnOnEarlyRepayment: returnOnEarlyRepayment(
          savings.interestSaved,
          optimized.totals.totalExtra,
        ),
        npv: npv(optimizedCashFlows, investmentParams.expectedReturn),
      },
    };
  }, [config, extras, investmentParams]);
}

/** True once the persisted store has rehydrated from LocalStorage (avoids SSR mismatch). */
export function useHydrated(): boolean {
  return useLoanStore((s) => s.hasHydrated);
}
