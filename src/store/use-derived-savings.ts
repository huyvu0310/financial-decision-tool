import { useMemo } from "react";
import { Decimal } from "@/lib/loan-engine/decimal-config";
import { toDec, fromDec, toISODate } from "@/lib/loan-engine";
import {
  accruedInterest,
  planCashRequirements,
  optimizeWithdrawals,
  compareWithdrawalStrategies,
  computeFinancialImpact,
  deriveTotalSavingsRemaining,
  type CashRequirement,
  type CashRequirementsPlan,
  type WithdrawalPlan,
  type StrategyComparison,
  type FinancialImpact,
} from "@/lib/savings-engine";
import { useLoanStore } from "./use-loan-store";

/**
 * Derived savings view layer (PRD §23–27, F5 Critical).
 *
 * Every engine call is wrapped in its own try/catch so a single malformed
 * record (e.g. LocalStorage tampered outside the app, or a future schema
 * gap `normalizePersistedState` didn't anticipate) degrades to an ERROR
 * STATE the UI can render as a fixable message — it must NEVER throw during
 * render and take down the whole Savings tab.
 */
export interface DerivedSavingsError {
  message: string;
  /** id of the offending savings account / cash requirement, when known. */
  recordId?: string;
}

export interface PortfolioTotals {
  totalPrincipal: string;
  totalAccruedInterest: string;
  count: number;
}

export interface DerivedSavings {
  portfolioTotals: PortfolioTotals | null;
  requirementsPlan: CashRequirementsPlan | null;
  downPaymentRequirement: CashRequirement | null;
  optimizerPlan: WithdrawalPlan | null;
  strategyComparison: StrategyComparison | null;
  financialImpact: FinancialImpact | null;
  error: DerivedSavingsError | null;
}

const EMPTY: DerivedSavings = {
  portfolioTotals: null,
  requirementsPlan: null,
  downPaymentRequirement: null,
  optimizerPlan: null,
  strategyComparison: null,
  financialImpact: null,
  error: null,
};

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Lỗi không xác định.";
}

export function useDerivedSavings(): DerivedSavings {
  const accounts = useLoanStore((s) => s.savingsAccounts);
  const cashRequirements = useLoanStore((s) => s.cashRequirements);
  const housePlan = useLoanStore((s) => s.housePlan);
  const config = useLoanStore((s) => s.config);

  return useMemo<DerivedSavings>(() => {
    // 1) Portfolio totals — per-account try/catch so ONE bad account names
    // itself in the error instead of blanking the whole portfolio.
    const today = toISODate(new Date());
    let totalPrincipal = new Decimal(0);
    let totalAccrued = new Decimal(0);
    for (const account of accounts) {
      try {
        totalPrincipal = totalPrincipal.plus(toDec(account.principal));
        totalAccrued = totalAccrued.plus(accruedInterest(account, today));
      } catch (err) {
        return {
          ...EMPTY,
          error: {
            message: `Sổ tiết kiệm "${account.name ?? account.id}" có dữ liệu không hợp lệ: ${errorMessage(err)}`,
            recordId: account.id,
          },
        };
      }
    }
    const portfolioTotals: PortfolioTotals = {
      totalPrincipal: fromDec(totalPrincipal),
      totalAccruedInterest: fromDec(totalAccrued),
      count: accounts.length,
    };

    // 2) Multi-requirement cash plan (§24) — all requirements together.
    let requirementsPlan: CashRequirementsPlan;
    try {
      requirementsPlan = planCashRequirements(accounts, cashRequirements);
    } catch (err) {
      return {
        ...EMPTY,
        portfolioTotals,
        error: { message: `Không thể lập kế hoạch nhu cầu tiền mặt: ${errorMessage(err)}` },
      };
    }

    // 3) §25–27 — optimizer/strategy/impact are bound to the EXPLICIT
    // down-payment requirement (F9), never a transient selection. Until the
    // user binds one, these stay null and the UI shows a guidance message.
    const downPaymentRequirement =
      cashRequirements.find((r) => r.id === housePlan.downPaymentRequirementId) ?? null;

    if (!downPaymentRequirement) {
      return { ...EMPTY, portfolioTotals, requirementsPlan, downPaymentRequirement: null };
    }

    try {
      const optimizerPlan = optimizeWithdrawals(
        accounts,
        downPaymentRequirement.amount,
        downPaymentRequirement.requiredByDate,
      );
      const strategyComparison = compareWithdrawalStrategies(
        accounts,
        downPaymentRequirement.amount,
        downPaymentRequirement.requiredByDate,
      );
      // M-4: pass the FULL post-plan savings figure (all accounts, not just
      // the ones the optimizer touched) so the §27 panel's net worth doesn't
      // silently drop untouched deposits.
      const savingsRemaining = fromDec(deriveTotalSavingsRemaining(accounts, optimizerPlan));
      const financialImpact = computeFinancialImpact(
        config,
        {
          purchasePrice: housePlan.purchasePrice,
          downPayment: housePlan.downPayment,
          savingsRemaining,
        },
        optimizerPlan,
      );

      return {
        portfolioTotals,
        requirementsPlan,
        downPaymentRequirement,
        optimizerPlan,
        strategyComparison,
        financialImpact,
        error: null,
      };
    } catch (err) {
      return {
        ...EMPTY,
        portfolioTotals,
        requirementsPlan,
        downPaymentRequirement,
        error: {
          message: `Không thể tính kế hoạch rút tiền / tác động tài chính cho nhu cầu "${
            downPaymentRequirement.name ?? downPaymentRequirement.id
          }": ${errorMessage(err)}`,
          recordId: downPaymentRequirement.id,
        },
      };
    }
  }, [accounts, cashRequirements, housePlan, config]);
}
