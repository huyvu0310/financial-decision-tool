"use client";
import React, { useMemo } from "react";
import { AlertTriangle } from "lucide-react";
import { useLoanStore } from "@/store/use-loan-store";
import { useHydrated } from "@/store/use-derived";
import { compareScenarios } from "@/lib/loan-engine";
import { formatCurrency, formatDate } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

/**
 * Side-by-side scenario comparison table using compareScenarios() from the engine.
 * Shows per-scenario: totalInterest, totalPayment, totalPenalty, loanEndDate,
 * netSavings, monthsReduced.
 *
 * F4 High (H-2): `compareScenarios` can throw if a scenario's strategy carries
 * a malformed date that slipped past the import validator / rehydrate
 * normalizer (defense-in-depth) — wrapped so ONE bad scenario degrades to a
 * fixable error message instead of crashing the whole render (mirrors the
 * `useDerivedSavings` error-state pattern, F5).
 */
export function ScenarioComparisonTable() {
  const hydrated = useHydrated();
  const config = useLoanStore((s) => s.config);
  const scenarios = useLoanStore((s) => s.scenarios);
  const currency = config.currency;

  const comparison = useMemo(() => {
    try {
      return { data: compareScenarios(config, scenarios), error: null as string | null };
    } catch (err) {
      return {
        data: null,
        error: err instanceof Error ? err.message : "Lỗi không xác định.",
      };
    }
  }, [config, scenarios]);

  if (!hydrated) {
    return <div className="h-32 animate-pulse rounded bg-muted" />;
  }

  if (comparison.error) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <p>Không thể so sánh kịch bản: {comparison.error}</p>
      </div>
    );
  }

  if (scenarios.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-4 text-center">
        Chưa có kịch bản nào. Thêm kịch bản ở trên.
      </p>
    );
  }

  if (!comparison.data) return null; // unreachable (error is checked above); narrows the type

  const { results } = comparison.data;
  const fmt = (v: string) => formatCurrency(v, currency);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="font-bold text-base">So sánh kịch bản</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[140px]">Chỉ số</TableHead>
              {results.map((r) => (
                <TableHead key={r.id} className="text-right min-w-[130px]">
                  {r.name}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="text-muted-foreground text-sm">Tổng lãi</TableCell>
              {results.map((r) => (
                <TableCell key={r.id} className="text-right tabular-nums text-sm">
                  {fmt(r.totals.totalInterest)}
                </TableCell>
              ))}
            </TableRow>
            <TableRow>
              <TableCell className="text-muted-foreground text-sm">Tổng thanh toán</TableCell>
              {results.map((r) => (
                <TableCell key={r.id} className="text-right tabular-nums text-sm">
                  {fmt(r.totals.totalPayment)}
                </TableCell>
              ))}
            </TableRow>
            <TableRow>
              <TableCell className="text-muted-foreground text-sm">Tổng phí phạt</TableCell>
              {results.map((r) => (
                <TableCell key={r.id} className="text-right tabular-nums text-sm">
                  {fmt(r.totals.totalPenalty)}
                </TableCell>
              ))}
            </TableRow>
            <TableRow>
              <TableCell className="text-muted-foreground text-sm">Ngày kết thúc khoản vay</TableCell>
              {results.map((r) => (
                <TableCell key={r.id} className="text-right text-sm">
                  {formatDate(r.totals.loanEndDate)}
                </TableCell>
              ))}
            </TableRow>
            <TableRow>
              <TableCell className="text-muted-foreground text-sm">Tiết kiệm ròng</TableCell>
              {results.map((r) => (
                <TableCell
                  key={r.id}
                  className={`text-right tabular-nums text-sm font-medium ${
                    r.savings.netSavings !== "0" ? "text-success" : ""
                  }`}
                >
                  {fmt(r.savings.netSavings)}
                </TableCell>
              ))}
            </TableRow>
            <TableRow>
              <TableCell className="text-muted-foreground text-sm">Số tháng rút ngắn</TableCell>
              {results.map((r) => (
                <TableCell key={r.id} className="text-right text-sm">
                  {r.savings.monthsReduced}
                </TableCell>
              ))}
            </TableRow>
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
