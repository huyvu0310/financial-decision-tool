"use client";
import React from "react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer,
} from "recharts";
import { useDerivedLoan } from "@/store/use-derived";
import { useLoanStore } from "@/store/use-loan-store";
import { interestVsPrincipal, formatCurrency } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Stacked area chart: interest vs principal composition per month.
 */
export function InterestVsPrincipalChart() {
  const currency = useLoanStore((s) => s.config.currency);
  const { optimized } = useDerivedLoan();
  const data = interestVsPrincipal(optimized);

  const tickFormatter = (_: unknown, index: number) =>
    index % 12 === 0 ? (data[index]?.label ?? "") : "";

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
        <CardTitle className="text-sm">Lãi và gốc theo tháng</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="rounded-xl border border-border bg-muted/40 p-3 h-64 overflow-x-auto">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} tickFormatter={tickFormatter} interval={0} />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748B" }}
                tickFormatter={(v: number) => formatCurrency(v, currency).replace(/[^\d,. ]/g, "").trim()}
                width={80}
              />
              <Tooltip
                formatter={(value: number, name: string) => [formatCurrency(value, currency), name]}
                contentStyle={tooltipStyle}
              />
              <Legend />
              <Area
                type="monotone"
                dataKey="interest"
                name="Lãi"
                stackId="ip"
                stroke="#EF4444"
                fill="rgba(239,68,68,0.25)"
              />
              <Area
                type="monotone"
                dataKey="principal"
                name="Gốc"
                stackId="ip"
                stroke="#0052FF"
                fill="rgba(0,82,255,0.15)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
