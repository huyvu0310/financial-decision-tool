"use client";
import React from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { useHydrated } from "@/store/use-derived";
import { useDerivedSavings } from "@/store/use-derived-savings";
import { formatCurrency } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

/**
 * §26 strategy comparison — 4 withdrawal strategies for the BOUND
 * down-payment requirement (F9, same binding §27 uses). Highlights the
 * engine-recommended strategy.
 */
export function StrategyComparisonTable() {
  const hydrated = useHydrated();
  const currency = useLoanStore((s) => s.config.currency);
  const { strategyComparison, downPaymentRequirement } = useDerivedSavings();

  if (!hydrated) {
    return <div className="h-32 animate-pulse rounded bg-muted" />;
  }

  if (!downPaymentRequirement || !strategyComparison) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="font-bold text-base">So sánh chiến lược rút tiền (§26)</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground py-4 text-center">
            Chưa gán nhu cầu tiền mặt cho khoản trả trước nhà. Vào mục &quot;Nhu cầu tiền mặt&quot; và
            bấm &quot;Đặt làm trả trước nhà&quot; trên nhu cầu tương ứng.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="font-bold text-base">So sánh chiến lược rút tiền (§26)</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Chiến lược</TableHead>
              <TableHead className="text-right">Mất lãi</TableHead>
              <TableHead className="text-right">Phạt</TableHead>
              <TableHead className="text-right">Tổng chi phí</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {strategyComparison.strategies.map((s) => {
              const recommended = s.id === strategyComparison.recommendedId;
              return (
                <TableRow key={s.id} className={recommended ? "bg-success/5" : undefined}>
                  <TableCell className="text-sm">
                    <div className="flex items-center gap-2">
                      {s.label}
                      {recommended && <Badge variant="success">Khuyến nghị</Badge>}
                      {s.plan.status !== "OK" && <Badge variant="destructive">Thiếu tiền</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(s.plan.totalLostInterest, currency)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCurrency(s.plan.totalPenalty, currency)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums font-semibold">
                    {formatCurrency(s.plan.totalCost, currency)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
