"use client";
import React, { useMemo } from "react";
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
 */
export function ScenarioComparisonTable() {
  const hydrated = useHydrated();
  const config = useLoanStore((s) => s.config);
  const scenarios = useLoanStore((s) => s.scenarios);
  const currency = config.currency;

  const comparison = useMemo(
    () => compareScenarios(config, scenarios),
    [config, scenarios],
  );

  if (!hydrated) {
    return <div className="h-32 animate-pulse rounded bg-muted" />;
  }

  if (scenarios.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-4 text-center">
        No scenarios defined. Add one above.
      </p>
    );
  }

  const fmt = (v: string) => formatCurrency(v, currency);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Scenario Comparison</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[140px]">Metric</TableHead>
              {comparison.results.map((r) => (
                <TableHead key={r.id} className="text-right min-w-[130px]">
                  {r.name}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="text-muted-foreground text-sm">Total Interest</TableCell>
              {comparison.results.map((r) => (
                <TableCell key={r.id} className="text-right tabular-nums text-sm">
                  {fmt(r.totals.totalInterest)}
                </TableCell>
              ))}
            </TableRow>
            <TableRow>
              <TableCell className="text-muted-foreground text-sm">Total Payment</TableCell>
              {comparison.results.map((r) => (
                <TableCell key={r.id} className="text-right tabular-nums text-sm">
                  {fmt(r.totals.totalPayment)}
                </TableCell>
              ))}
            </TableRow>
            <TableRow>
              <TableCell className="text-muted-foreground text-sm">Total Penalty</TableCell>
              {comparison.results.map((r) => (
                <TableCell key={r.id} className="text-right tabular-nums text-sm">
                  {fmt(r.totals.totalPenalty)}
                </TableCell>
              ))}
            </TableRow>
            <TableRow>
              <TableCell className="text-muted-foreground text-sm">Loan End Date</TableCell>
              {comparison.results.map((r) => (
                <TableCell key={r.id} className="text-right text-sm">
                  {formatDate(r.totals.loanEndDate)}
                </TableCell>
              ))}
            </TableRow>
            <TableRow>
              <TableCell className="text-muted-foreground text-sm">Net Savings</TableCell>
              {comparison.results.map((r) => (
                <TableCell
                  key={r.id}
                  className={`text-right tabular-nums text-sm font-medium ${
                    r.savings.netSavings !== "0" ? "text-green-600 dark:text-green-400" : ""
                  }`}
                >
                  {fmt(r.savings.netSavings)}
                </TableCell>
              ))}
            </TableRow>
            <TableRow>
              <TableCell className="text-muted-foreground text-sm">Months Reduced</TableCell>
              {comparison.results.map((r) => (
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
