"use client";
import React from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer,
} from "recharts";
import { useDerivedLoan } from "@/store/use-derived";
import { useLoanStore } from "@/store/use-loan-store";
import { remainingPrincipalSeries, formatCurrency } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Line chart: remaining principal original vs optimized over time.
 * Data from chart-engine (already numbers, safe for Recharts).
 */
export function RemainingPrincipalChart() {
  const currency = useLoanStore((s) => s.config.currency);
  const { baseline, optimized } = useDerivedLoan();
  const data = remainingPrincipalSeries(baseline, optimized);

  // Downsample to monthly labels but show every 6th tick on x axis
  const tickFormatter = (_: unknown, index: number) => {
    if (index % 12 === 0) return data[index]?.label ?? "";
    return "";
  };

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
        <CardTitle className="text-sm">Dư nợ còn lại theo thời gian</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="rounded-xl border border-border bg-muted/40 p-3 h-64 overflow-x-auto">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} tickFormatter={tickFormatter} interval={0} />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748B" }}
                tickFormatter={(v: number) => formatCurrency(v, currency).replace(/[^\d,. ]/g, "").trim()}
                width={80}
              />
              <Tooltip
                formatter={(value: number) => [formatCurrency(value, currency), ""]}
                labelClassName="font-medium"
                contentStyle={tooltipStyle}
              />
              <Legend />
              <Line type="monotone" dataKey="original" name="Khoản vay gốc" stroke="#94A3B8" dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="optimized" name="Khoản vay tối ưu" stroke="#0052FF" dot={false} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
