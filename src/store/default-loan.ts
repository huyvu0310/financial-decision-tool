import type { InvestmentParams, LoanConfig } from "@/lib/loan-engine";
import type { HousePlanInputs } from "@/lib/savings-engine";

/**
 * Default loan configuration (PRD examples — VND, 6.8% fixed, standard penalty
 * bands). Used as the initial persisted state. Dates are fixed strings to keep
 * server and client renders identical (no hydration mismatch).
 */
export const DEFAULT_CONFIG: LoanConfig = {
  amount: "1000000000",
  startDate: "2026-01-01",
  termYears: 20,
  repaymentMethod: "equal-principal",
  currency: "VND",
  interest: {
    type: "fixed",
    fixedRate: 6.8,
    fixedMonths: 24,
    margin: 3.5,
    baseRateTimeline: [{ effectiveDate: "2026-01-01", baseRate: 5 }],
  },
  penalty: {
    type: "percent-of-extra",
    rules: [
      { fromYear: 1, toYear: 1, value: 2 },
      { fromYear: 2, toYear: 2, value: 1.5 },
      { fromYear: 3, toYear: 3, value: 1 },
      { fromYear: 4, value: 0 },
    ],
  },
  recalcMode: "reduce-term",
};

export const DEFAULT_INVESTMENT: InvestmentParams = {
  expectedReturn: 10,
  tax: 0,
  inflation: 4,
  horizonYears: 10,
};

/**
 * Full §28 house-plan defaults (store `version: 3`, P5 — extends P4's
 * minimal §27 slice). Zero-valued so a fresh/legacy-migrated user sees an
 * obviously-unset plan rather than a misleadingly "real" number.
 * `purchaseDate` mirrors `DEFAULT_CONFIG.startDate` for a stable SSR render
 * (no hydration mismatch, same rationale as loan-engine's fixed dates).
 */
export const DEFAULT_HOUSE_PLAN: HousePlanInputs = {
  purchasePrice: "0",
  downPayment: "0",
  purchaseDate: "2026-01-01",
  mortgage: { termYears: 20, interestRate: 6.8, repaymentMethod: "equal-principal" },
  currentCash: "0",
  monthlyIncome: "0",
  monthlyExpenses: "0",
  emergencyFundMonths: 6,
  horizonMonths: 120,
};
