"use client";
import React, { useState, useMemo } from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { useHydrated } from "@/store/use-derived";
import {
  generateBaseline,
  generateSchedule,
  computeSavings,
  breakEven,
  formatCurrency,
  sanitizeMoneyInput,
} from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const PRESETS = [
  { label: "20M", value: "20000000" },
  { label: "50M", value: "50000000" },
  { label: "100M", value: "100000000" },
  { label: "500M", value: "500000000" },
];

/**
 * What-if panel — transient computation only (no store mutation).
 * Computes generateSchedule with a hypothetical extra repayment today
 * and shows: interest saved, penalty, net savings, months reduced, break-even.
 */
export function WhatIfPanel() {
  const hydrated = useHydrated();
  const config = useLoanStore((s) => s.config);
  const currency = config.currency;

  const [amount, setAmount] = useState("50000000");
  const [date, setDate] = useState(config.startDate);

  const result = useMemo(() => {
    const clean = sanitizeMoneyInput(amount);
    if (clean === null || parseFloat(clean) <= 0 || !date) return null;
    const baseline = generateBaseline(config);
    const hypothetical = generateSchedule(config, [
      { id: "whatif", date, amount: clean },
    ]);
    const savings = computeSavings(baseline, hypothetical);
    const be = breakEven(baseline, hypothetical);
    return { savings, be };
  }, [config, amount, date]);

  if (!hydrated) {
    return <div className="h-40 animate-pulse rounded bg-muted" />;
  }

  const fmt = (v: string) => formatCurrency(v, currency);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="font-bold text-base">Phân tích giả định</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Preset buttons */}
        <div className="space-y-1">
          <Label>Mức nhanh</Label>
          <div className="flex gap-2 flex-wrap">
            {PRESETS.map((p) => (
              <Button
                key={p.value}
                size="sm"
                variant={amount === p.value ? "default" : "outline"}
                onClick={() => setAmount(p.value)}
              >
                {p.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Custom amount + date */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="wi-amount">Số tiền tùy chỉnh</Label>
            <Input
              id="wi-amount"
              type="text"
              inputMode="numeric"
              placeholder="e.g. 200000000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="wi-date">Ngày trả nợ</Label>
            <Input
              id="wi-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        {/* Results */}
        {result ? (
          <div className="rounded-xl border border-border bg-muted p-5 space-y-3">
            <ResultRow label="Lãi tiết kiệm được" value={fmt(result.savings.interestSaved)} highlight />
            <ResultRow label="Phí phạt đã trả" value={fmt(result.savings.penaltyPaid)} />
            <ResultRow label="Tiết kiệm ròng" value={fmt(result.savings.netSavings)} highlight />
            <ResultRow label="Số tháng rút ngắn" value={String(result.savings.monthsReduced)} />
            <ResultRow
              label="Điểm hòa vốn"
              value={
                result.be.months === null
                  ? "Không bao giờ"
                  : result.be.months === 0
                  ? "Ngay lập tức (không phí phạt)"
                  : `${result.be.months} tháng`
              }
            />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nhập số tiền và ngày hợp lệ để xem kết quả.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function ResultRow({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={`text-sm font-medium tabular-nums ${highlight ? "text-success" : ""}`}>
        {value}
      </span>
    </div>
  );
}
