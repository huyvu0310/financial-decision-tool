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
        <CardTitle className="text-sm">Dòng tiền hàng tháng</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="rounded-xl border border-border bg-muted/40 p-3 h-64 overflow-x-auto">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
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
              <Bar dataKey="scheduled" name="Khoản trả theo lịch" stackId="cf" fill="#0052FF" />
              <Bar dataKey="extra" name="Trả thêm" stackId="cf" fill="#10B981" />
              <Bar dataKey="penalty" name="Phí phạt" stackId="cf" fill="#EF4444" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
