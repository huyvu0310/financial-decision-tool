"use client";
import React from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useDerivedLoan } from "@/store/use-derived";
import { useLoanStore } from "@/store/use-loan-store";
import { interestPaidYearly, formatCurrency } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Bar chart: interest paid per loan year (optimized schedule).
 */
export function InterestYearlyChart() {
  const currency = useLoanStore((s) => s.config.currency);
  const { optimized } = useDerivedLoan();
  const data = interestPaidYearly(optimized);

  const tooltipStyle = {
    borderRadius: 12,
    border: "1px solid #E2E8F0",
    background: "#FFFFFF",
    boxShadow: "0 10px 15px rgba(0,0,0,0.08)",
    fontSize: 12,
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Lãi đã trả theo năm</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="rounded-xl border border-border bg-muted/40 p-3 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="year" tick={{ fontSize: 11, fill: "#64748B" }} tickFormatter={(v) => `Y${v}`} />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748B" }}
                tickFormatter={(v: number) => formatCurrency(v, currency).replace(/[^\d,. ]/g, "").trim()}
                width={80}
              />
              <Tooltip
                formatter={(value: number) => [formatCurrency(value, currency), "Lãi"]}
                contentStyle={tooltipStyle}
              />
              <Bar dataKey="interest" name="Lãi" fill="#94A3B8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
