"use client";
import React from "react";
import { useDerivedLoan, useHydrated } from "@/store/use-derived";
import { useLoanStore } from "@/store/use-loan-store";
import { formatCurrency, formatPercent, toDec } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Gauge, TrendingUp, Percent, Calculator } from "lucide-react";

/**
 * Advanced Metrics card (PRD §19, audit gap) — surfaces effectiveInterestCost,
 * returnOnEarlyRepayment, NPV, and earlyRepaymentIrr. All four are already
 * computed by the engine (`metrics-engine.ts`) and wired into `use-derived.ts`
 * — this is purely the missing UI surface, no new engine math. Shows "—" when
 * a metric hasn't converged or there is no early-repayment cost to measure.
 */
export function AdvancedMetricsCard() {
  const hydrated = useHydrated();
  const currency = useLoanStore((s) => s.config.currency);
  const { optimized, advancedMetrics } = useDerivedLoan();

  if (!hydrated) {
    return <div className="h-40 animate-pulse rounded bg-muted" />;
  }

  const hasExtra = toDec(optimized.totals.totalExtra).gt(0);
  const fmt = (v: string) => formatCurrency(v, currency);

  const metrics: { label: string; value: string; icon: React.ReactNode }[] = [
    {
      label: "Chi phí lãi thực tế (hàng năm)",
      value: advancedMetrics.effectiveInterestCost.converged
        ? formatPercent(advancedMetrics.effectiveInterestCost.rate)
        : "—",
      icon: <Percent className="h-4 w-4" />,
    },
    {
      label: "IRR của khoản trả trước hạn",
      value:
        hasExtra && advancedMetrics.earlyRepaymentIrr.converged
          ? formatPercent(advancedMetrics.earlyRepaymentIrr.rate)
          : "—",
      icon: <TrendingUp className="h-4 w-4" />,
    },
    {
      label: "Tỷ suất sinh lời trên tiền trả trước",
      value: hasExtra ? `${advancedMetrics.returnOnEarlyRepayment.toFixed(2)}x` : "—",
      icon: <Gauge className="h-4 w-4" />,
    },
    {
      label: "NPV dòng tiền khoản vay (tối ưu)",
      value: fmt(advancedMetrics.npv.toFixed()),
      icon: <Calculator className="h-4 w-4" />,
    },
  ];

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="font-bold text-base">Chỉ số nâng cao</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map((m) => (
            <div key={m.label} className="rounded-xl border border-border bg-muted p-4">
              <div className="mb-2 flex items-center gap-2 text-muted-foreground">
                {m.icon}
                <dt className="text-xs font-medium uppercase tracking-wide">{m.label}</dt>
              </div>
              <dd className="text-lg font-semibold tabular-nums">{m.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
