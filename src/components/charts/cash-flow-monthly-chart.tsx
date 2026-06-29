"use client";
import React from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer,
} from "recharts";
import { useDerivedLoan } from "@/store/use-derived";
import { useLoanStore } from "@/store/use-loan-store";
import { cashFlowMonthly, formatCurrency } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Stacked bar chart: monthly cash flow — scheduled + extra + penalty.
 */
export function CashFlowMonthlyChart() {
  const currency = useLoanStore((s) => s.config.currency);
  const { optimized } = useDerivedLoan();
  const data = cashFlowMonthly(optimized);

  const tickFormatter = (_: unknown, index: number) =>
    index % 12 === 0 ? (data[index]?.label ?? "") : "";

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Monthly Cash Flow</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-64 overflow-x-auto">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} tickFormatter={tickFormatter} interval={0} />
              <YAxis
                tick={{ fontSize: 11 }}
                tickFormatter={(v: number) => formatCurrency(v, currency).replace(/[^\d,. ]/g, "").trim()}
                width={80}
              />
              <Tooltip formatter={(value: number, name: string) => [formatCurrency(value, currency), name]} />
              <Legend />
              <Bar dataKey="scheduled" name="Scheduled" stackId="cf" fill="hsl(var(--primary))" />
              <Bar dataKey="extra" name="Extra" stackId="cf" fill="hsl(var(--success))" />
              <Bar dataKey="penalty" name="Penalty" stackId="cf" fill="hsl(var(--destructive))" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
