"use client";
import React from "react";
import { useDerivedLoan } from "@/store/use-derived";
import { useLoanStore } from "@/store/use-loan-store";
import { formatCurrency, formatDate } from "@/lib/loan-engine";
import { Card } from "@/components/ui/card";
import { TrendingDown, PiggyBank, Wallet } from "lucide-react";
import { VerdictHero } from "./verdict-hero";

/** Skeleton placeholder shown before hydration. */
function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-muted ${className}`} />;
}

interface StatLine {
  label: string;
  value: string;
}

/** A white summary card with a gradient icon badge. */
function StatCard({
  title,
  icon,
  lines,
  highlight,
}: {
  title: string;
  icon: React.ReactNode;
  lines: StatLine[];
  highlight?: boolean;
}) {
  return (
    <Card className="group p-6">
      <div className="mb-5 flex items-center gap-3">
        <div
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white shadow-accent transition-transform duration-300 group-hover:scale-110 ${
            highlight
              ? "bg-success shadow-none"
              : "bg-gradient-to-br from-brand to-brand-light"
          }`}
        >
          {icon}
        </div>
        <h3 className="font-mono text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
          {title}
        </h3>
      </div>
      <dl className="space-y-3">
        {lines.map((l) => (
          <div key={l.label} className="flex items-center justify-between gap-3">
            <dt className="text-sm text-muted-foreground">{l.label}</dt>
            <dd
              className={`text-sm font-semibold tabular-nums ${
                highlight ? "text-success" : "text-foreground"
              }`}
            >
              {l.value}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function SummaryCards() {
  const currency = useLoanStore((s) => s.config.currency);
  const { baseline, optimized, savings } = useDerivedLoan();
  const fmt = (v: string) => formatCurrency(v, currency);

  return (
    <div className="animate-fade-up space-y-6">
      <VerdictHero />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <StatCard
          title="Khoản vay gốc"
          icon={<Wallet className="h-5 w-5" />}
          lines={[
            { label: "Tổng lãi", value: fmt(baseline.totals.totalInterest) },
            { label: "Tổng thanh toán", value: fmt(baseline.totals.totalPayment) },
            { label: "Tổng gốc", value: fmt(baseline.totals.totalPrincipal) },
            { label: "Ngày kết thúc", value: formatDate(baseline.totals.loanEndDate) },
          ]}
        />
        <StatCard
          title="Khoản vay tối ưu"
          icon={<TrendingDown className="h-5 w-5" />}
          lines={[
            { label: "Tổng lãi", value: fmt(optimized.totals.totalInterest) },
            { label: "Tổng thanh toán", value: fmt(optimized.totals.totalPayment) },
            { label: "Tổng phí phạt", value: fmt(optimized.totals.totalPenalty) },
            { label: "Ngày kết thúc", value: formatDate(optimized.totals.loanEndDate) },
          ]}
        />
        <StatCard
          title="Tiết kiệm"
          icon={<PiggyBank className="h-5 w-5" />}
          highlight
          lines={[
            { label: "Lãi tiết kiệm được", value: fmt(savings.interestSaved) },
            { label: "Phí phạt đã trả", value: fmt(savings.penaltyPaid) },
            { label: "Tiết kiệm ròng", value: fmt(savings.netSavings) },
            {
              label: "Số tháng rút ngắn",
              value: `${savings.monthsReduced} tháng (${savings.yearsReduced} năm)`,
            },
          ]}
        />
      </div>
    </div>
  );
}

/** Hydration-safe wrapper — renders skeletons until the store is ready. */
export function SummaryCardsHydrated() {
  const hasHydrated = useLoanStore((s) => s.hasHydrated);
  if (!hasHydrated) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-48 w-full" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Card key={i} className="p-6">
              <Skeleton className="mb-5 h-11 w-11" />
              <div className="space-y-3">
                {[0, 1, 2, 3].map((j) => (
                  <Skeleton key={j} className="h-5 w-full" />
                ))}
              </div>
            </Card>
          ))}
        </div>
      </div>
    );
  }
  return <SummaryCards />;
}
