import { useMemo } from "react";
import { planHousePurchase, type HousePurchasePlan } from "@/lib/savings-engine";
import { toISODate } from "@/lib/loan-engine";
import { useLoanStore } from "./use-loan-store";

/**
 * Derived §28 house-purchase plan (mirrors `useDerivedSavings`' F5 error-state
 * pattern). `planHousePurchase` is wrapped in try/catch so a single malformed
 * persisted field (or a future schema gap the normalizer/validator didn't
 * anticipate) degrades to a fixable error message instead of crashing the
 * House tab's render.
 */
export interface DerivedHousePlanError {
  message: string;
}

export interface DerivedHousePlan {
  plan: HousePurchasePlan | null;
  error: DerivedHousePlanError | null;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Lỗi không xác định.";
}

export function useDerivedHousePlan(): DerivedHousePlan {
  const housePlan = useLoanStore((s) => s.housePlan);
  const savingsAccounts = useLoanStore((s) => s.savingsAccounts);
  const penalty = useLoanStore((s) => s.config.penalty);

  return useMemo<DerivedHousePlan>(() => {
    try {
      const today = toISODate(new Date());
      const plan = planHousePurchase(housePlan, savingsAccounts, penalty, today);
      return { plan, error: null };
    } catch (err) {
      return {
        plan: null,
        error: { message: `Không thể lập kế hoạch mua nhà: ${errorMessage(err)}` },
      };
    }
  }, [housePlan, savingsAccounts, penalty]);
}
