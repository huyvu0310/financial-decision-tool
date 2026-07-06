"use client";
import React from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { useHydrated } from "@/store/use-derived";
import { useDerivedSavings } from "@/store/use-derived-savings";
import { formatCurrency } from "@/lib/loan-engine";
import { Card } from "@/components/ui/card";
import { PiggyBank, Percent, Layers } from "lucide-react";

/** A compact stat card — icon, label, value. */
function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Card className="p-6">
      <div className="mb-3 flex items-center gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand to-brand-light text-white">
          {icon}
        </div>
        <p className="font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      </div>
      <p className="text-xl font-bold tabular-nums text-foreground">{value}</p>
    </Card>
  );
}

/**
 * §23 portfolio summary cards: total principal, total accrued interest,
 * account count. F11 — a single STATIC info line about tax being the user's
 * own responsibility; never a computed tax warning.
 */
export function SavingsPortfolioSummary() {
  const hydrated = useHydrated();
  const currency = useLoanStore((s) => s.config.currency);
  const { portfolioTotals } = useDerivedSavings();

  if (!hydrated) {
    return <div className="h-24 animate-pulse rounded bg-muted" />;
  }

  const totals = portfolioTotals ?? { totalPrincipal: "0", totalAccruedInterest: "0", count: 0 };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <StatCard
          icon={<PiggyBank className="h-5 w-5" />}
          label="Tổng gốc"
          value={formatCurrency(totals.totalPrincipal, currency)}
        />
        <StatCard
          icon={<Percent className="h-5 w-5" />}
          label="Lãi tích lũy (đến hôm nay)"
          value={formatCurrency(totals.totalAccruedInterest, currency)}
        />
        <StatCard
          icon={<Layers className="h-5 w-5" />}
          label="Số sổ tiết kiệm"
          value={String(totals.count)}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Số liệu chưa tính thuế thu nhập từ lãi tiền gửi — người dùng tự chịu trách nhiệm kê khai theo quy định hiện hành.
      </p>
    </div>
  );
}
