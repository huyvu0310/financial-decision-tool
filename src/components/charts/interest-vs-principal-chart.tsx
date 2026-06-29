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

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Interest vs Principal Composition</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-64 overflow-x-auto">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} tickFormatter={tickFormatter} interval={0} />
              <YAxis
                tick={{ fontSize: 11 }}
                tickFormatter={(v: number) => formatCurrency(v, currency).replace(/[^\d,. ]/g, "").trim()}
                width={80}
              />
              <Tooltip formatter={(value: number, name: string) => [formatCurrency(value, currency), name]} />
              <Legend />
              <Area
                type="monotone"
                dataKey="interest"
                name="Interest"
                stackId="ip"
                stroke="hsl(var(--destructive))"
                fill="hsl(var(--destructive) / 0.3)"
              />
              <Area
                type="monotone"
                dataKey="principal"
                name="Principal"
                stackId="ip"
                stroke="hsl(var(--primary))"
                fill="hsl(var(--primary) / 0.3)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
