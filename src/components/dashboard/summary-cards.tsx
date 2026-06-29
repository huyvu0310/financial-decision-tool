"use client";
import React from "react";
import { useDerivedLoan } from "@/store/use-derived";
import { useLoanStore } from "@/store/use-loan-store";
import { formatCurrency, formatDate } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Skeleton placeholder shown before hydration. */
function StatSkeleton() {
  return <div className="h-6 w-32 animate-pulse rounded bg-muted" />;
}

interface StatRowProps {
  label: string;
  value: string;
  highlight?: boolean;
}

function StatRow({ label, value, highlight }: StatRowProps) {
  return (
    <div className="flex items-center justify-between py-1 border-b last:border-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={`text-sm font-medium tabular-nums ${highlight ? "text-success" : ""}`}>
        {value}
      </span>
    </div>
  );
}

/**
 * Dashboard summary cards: Original Loan | Optimized Loan | Savings.
 * All numbers come from useDerivedLoan — no math here.
 */
export function SummaryCards() {
  const currency = useLoanStore((s) => s.config.currency);
  const { baseline, optimized, savings } = useDerivedLoan();

  const fmt = (v: string) => formatCurrency(v, currency);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {/* Original Loan */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Original Loan
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-0">
          <StatRow label="Total Interest" value={fmt(baseline.totals.totalInterest)} />
          <StatRow label="Total Payment" value={fmt(baseline.totals.totalPayment)} />
          <StatRow label="Total Principal" value={fmt(baseline.totals.totalPrincipal)} />
          <StatRow label="End Date" value={formatDate(baseline.totals.loanEndDate)} />
        </CardContent>
      </Card>

      {/* Optimized Loan */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Optimized Loan
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-0">
          <StatRow label="Total Interest" value={fmt(optimized.totals.totalInterest)} />
          <StatRow label="Total Payment" value={fmt(optimized.totals.totalPayment)} />
          <StatRow label="Total Penalty" value={fmt(optimized.totals.totalPenalty)} />
          <StatRow label="End Date" value={formatDate(optimized.totals.loanEndDate)} />
        </CardContent>
      </Card>

      {/* Savings */}
      <Card className="border-success/40 bg-success/5">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-success uppercase tracking-wide">
            Savings
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-0">
          <StatRow label="Interest Saved" value={fmt(savings.interestSaved)} highlight />
          <StatRow label="Penalty Paid" value={fmt(savings.penaltyPaid)} />
          <StatRow label="Net Savings" value={fmt(savings.netSavings)} highlight />
          <StatRow label="Months Reduced" value={String(savings.monthsReduced)} />
          <StatRow label="Years Reduced" value={savings.yearsReduced.toFixed(1)} />
        </CardContent>
      </Card>
    </div>
  );
}

/** Hydration-safe wrapper — renders skeletons until store is ready. */
export function SummaryCardsHydrated() {
  const hasHydrated = useLoanStore((s) => s.hasHydrated);
  if (!hasHydrated) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i}>
            <CardHeader className="pb-2">
              <StatSkeleton />
            </CardHeader>
            <CardContent className="space-y-2">
              {[0, 1, 2, 3].map((j) => <StatSkeleton key={j} />)}
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }
  return <SummaryCards />;
}
