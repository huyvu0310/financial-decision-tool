"use client";
import React from "react";
import { useDerivedLoan, useHydrated } from "@/store/use-derived";
import { useLoanStore } from "@/store/use-loan-store";
import { formatCurrency } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Break-even view — reads from useDerivedLoan().breakEven.
 * Shows: penaltyPaid, monthlyInterestSaved, months, plain-language explanation.
 */
export function BreakEvenView() {
  const hydrated = useHydrated();
  const currency = useLoanStore((s) => s.config.currency);
  const { breakEven } = useDerivedLoan();

  if (!hydrated) {
    return <div className="h-32 animate-pulse rounded bg-muted" />;
  }

  const fmt = (v: { toFixed: () => string }) => formatCurrency(v.toFixed(), currency);
  const penaltyFmt = fmt(breakEven.penaltyPaid);
  const monthlySavedFmt = fmt(breakEven.monthlyInterestSaved);

  let explanation: string;
  if (breakEven.months === null) {
    explanation =
      "The penalty paid is never recovered through interest savings — early repayment does not break even within the loan term.";
  } else if (breakEven.months === 0) {
    explanation = "There is no prepayment penalty, so break-even is immediate.";
  } else {
    explanation = `After ${breakEven.months} month${breakEven.months === 1 ? "" : "s"}, the cumulative interest saved exceeds the penalty paid. From that point forward, every month delivers pure savings.`;
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Break-Even Analysis</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <MetricBox label="Penalty Paid" value={penaltyFmt} />
          <MetricBox label="Monthly Interest Saved" value={monthlySavedFmt} />
          <MetricBox
            label="Break-Even"
            value={
              breakEven.months === null
                ? "Never"
                : breakEven.months === 0
                ? "Immediate"
                : `${breakEven.months} months`
            }
            highlight={breakEven.months !== null}
          />
        </div>
        <p className="text-sm text-muted-foreground border-t pt-3">{explanation}</p>
      </CardContent>
    </Card>
  );
}

function MetricBox({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="rounded-lg border bg-muted/30 p-3 text-center">
      <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">{label}</p>
      <p className={`text-base font-semibold tabular-nums ${highlight ? "text-green-600 dark:text-green-400" : ""}`}>
        {value}
      </p>
    </div>
  );
}
