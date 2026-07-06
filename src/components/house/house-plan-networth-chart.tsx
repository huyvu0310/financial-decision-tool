"use client";
import React from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer,
} from "recharts";
import { useLoanStore } from "@/store/use-loan-store";
import { useDerivedHousePlan } from "@/store/use-derived-house-plan";
import { formatCurrency, formatMonthYear } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** §28 net-worth + cash projection chart — data straight from `useDerivedHousePlan`. */
export function HousePlanNetworthChart() {
  const currency = useLoanStore((s) => s.config.currency);
  const { plan } = useDerivedHousePlan();

  if (!plan || plan.cashFlow.length === 0) return null;

  const data = plan.cashFlow.map((row) => ({
    label: formatMonthYear(row.date),
    netWorth: Number(row.netWorth),
    closing: Number(row.closing),
  }));

  const tickFormatter = (_: unknown, index: number) => {
    const step = data.length > 36 ? 12 : 3;
    return index % step === 0 ? data[index]?.label ?? "" : "";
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
        <CardTitle className="text-sm">Tài sản ròng & tiền mặt theo thời gian</CardTitle>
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
              <Line type="monotone" dataKey="closing" name="Tiền mặt cuối kỳ" stroke="#94A3B8" dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="netWorth" name="Tài sản ròng" stroke="#0052FF" dot={false} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
