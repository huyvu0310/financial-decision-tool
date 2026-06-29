import { useMemo } from "react";
import {
  generateBaseline,
  generateSchedule,
  computeSavings,
  breakEven,
  recommendEarlyRepayment,
  type Schedule,
  type Savings,
} from "@/lib/loan-engine";
import { useLoanStore } from "./use-loan-store";

/**
 * Derived view layer (PRD §11). Recomputes schedules and metrics from store
 * inputs via useMemo — nothing here is persisted. UI components read these
 * instead of touching the engine directly.
 */
export interface DerivedLoan {
  baseline: Schedule;
  optimized: Schedule;
  savings: Savings;
  breakEven: ReturnType<typeof breakEven>;
  recommendation: ReturnType<typeof recommendEarlyRepayment>;
}

export function useDerivedLoan(): DerivedLoan {
  const config = useLoanStore((s) => s.config);
  const extras = useLoanStore((s) => s.extras);

  return useMemo(() => {
    const baseline = generateBaseline(config);
    const optimized = generateSchedule(config, extras);
    return {
      baseline,
      optimized,
      savings: computeSavings(baseline, optimized),
      breakEven: breakEven(baseline, optimized),
      recommendation: recommendEarlyRepayment(baseline, optimized),
    };
  }, [config, extras]);
}

/** True once the persisted store has rehydrated from LocalStorage (avoids SSR mismatch). */
export function useHydrated(): boolean {
  return useLoanStore((s) => s.hasHydrated);
}
