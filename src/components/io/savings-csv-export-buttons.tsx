"use client";
import { useLoanStore } from "@/store/use-loan-store";
import { useDerivedSavings } from "@/store/use-derived-savings";
import { useDerivedHousePlan } from "@/store/use-derived-house-plan";
import {
  savingsAccountsToCsv,
  withdrawalPlanToCsv,
  strategyComparisonToCsv,
  housePlanCashflowToCsv,
  downloadCsv,
} from "@/lib/io";
import { Button } from "@/components/ui/button";
import { FileSpreadsheet } from "lucide-react";

/**
 * Savings/house-purchase CSV export buttons (PRD §23–28, phase 6). Extracted
 * from `ImportExportBar` to keep that file under the project's ~200-line
 * guideline. Each button reads its own derived data and is guarded — it
 * renders only when the corresponding data is non-empty, so the toolbar
 * never shows a button that would export nothing.
 */
export function SavingsCsvExportButtons() {
  const savingsAccounts = useLoanStore((s) => s.savingsAccounts);
  const derivedSavings = useDerivedSavings();
  const derivedHousePlan = useDerivedHousePlan();

  return (
    <>
      {savingsAccounts.length > 0 && (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            downloadCsv("savings-accounts.csv", savingsAccountsToCsv(savingsAccounts))
          }
        >
          <FileSpreadsheet className="h-4 w-4 mr-1.5" />
          Xuất tài khoản tiết kiệm (CSV)
        </Button>
      )}

      {derivedSavings.optimizerPlan && derivedSavings.optimizerPlan.lines.length > 0 && (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            downloadCsv(
              "withdrawal-plan.csv",
              withdrawalPlanToCsv(derivedSavings.optimizerPlan!),
            )
          }
        >
          <FileSpreadsheet className="h-4 w-4 mr-1.5" />
          Xuất kế hoạch rút tiền (CSV)
        </Button>
      )}

      {derivedSavings.strategyComparison && (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            downloadCsv(
              "strategy-comparison.csv",
              strategyComparisonToCsv(derivedSavings.strategyComparison!),
            )
          }
        >
          <FileSpreadsheet className="h-4 w-4 mr-1.5" />
          Xuất so sánh chiến lược (CSV)
        </Button>
      )}

      {derivedHousePlan.plan && derivedHousePlan.plan.cashFlow.length > 0 && (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            downloadCsv(
              "house-plan-cashflow.csv",
              housePlanCashflowToCsv(derivedHousePlan.plan!),
            )
          }
        >
          <FileSpreadsheet className="h-4 w-4 mr-1.5" />
          Xuất dòng tiền mua nhà (CSV)
        </Button>
      )}
    </>
  );
}
