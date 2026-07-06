"use client";
import React, { useState, useMemo } from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { useHydrated } from "@/store/use-derived";
import { compareRepayVsInvest, formatCurrency, sanitizeMoneyInput } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InvestmentComparisonTable } from "./investment-comparison-table";

/**
 * Investment comparison — inputs bound to investmentParams via setInvestmentParams.
 * Local "amount to deploy" state (defaults to 300,000,000 VND).
 * Calls compareRepayVsInvest → renders Repay vs Invest table + recommendation
 * (table itself lives in `investment-comparison-table.tsx`).
 */
export function InvestmentComparison() {
  const hydrated = useHydrated();
  const config = useLoanStore((s) => s.config);
  const params = useLoanStore((s) => s.investmentParams);
  const setInvestmentParams = useLoanStore((s) => s.setInvestmentParams);
  const currency = config.currency;

  const [deployAmount, setDeployAmount] = useState("300000000");

  const result = useMemo(() => {
    const clean = sanitizeMoneyInput(deployAmount);
    if (clean === null || parseFloat(clean) <= 0) return null;
    try {
      return compareRepayVsInvest(config, clean, params);
    } catch {
      return null;
    }
  }, [config, params, deployAmount]);

  if (!hydrated) {
    return <div className="h-48 animate-pulse rounded bg-muted" />;
  }

  const fmt = (v: string) => formatCurrency(v, currency);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="font-bold text-base">Trả nợ hay Đầu tư</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Parameter inputs */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <ParamInput
            id="inv-return"
            label="Lợi suất kỳ vọng %"
            value={params.expectedReturn}
            onCommit={(v) => setInvestmentParams({ expectedReturn: v })}
            min={0}
            step={0.1}
          />
          <ParamInput
            id="inv-tax"
            label="Thuế trên lợi nhuận %"
            value={params.tax}
            onCommit={(v) => setInvestmentParams({ tax: v })}
            min={0}
            step={0.5}
          />
          <ParamInput
            id="inv-inflation"
            label="Lạm phát %"
            value={params.inflation}
            onCommit={(v) => setInvestmentParams({ inflation: v })}
            min={0}
            step={0.1}
          />
          <ParamInput
            id="inv-horizon"
            label="Thời gian (Năm)"
            value={params.horizonYears}
            onCommit={(v) => setInvestmentParams({ horizonYears: v })}
            min={1}
            step={1}
          />
          <div className="space-y-1">
            <Label htmlFor="inv-deploy">Số tiền sử dụng</Label>
            <Input
              id="inv-deploy"
              type="text"
              inputMode="numeric"
              value={deployAmount}
              onChange={(e) => setDeployAmount(e.target.value)}
              placeholder="300000000"
            />
          </div>
        </div>

        {/* Comparison table */}
        {result ? (
          <InvestmentComparisonTable result={result} params={params} fmt={fmt} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Nhập số tiền hợp lệ để xem so sánh.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/** Inline numeric param input with commit-on-blur. */
function ParamInput({
  id,
  label,
  value,
  onCommit,
  min,
  step,
}: {
  id: string;
  label: string;
  value: number;
  onCommit: (v: number) => void;
  min?: number;
  step?: number;
}) {
  const [local, setLocal] = useState(String(value));

  // Sync when store updates externally
  React.useEffect(() => {
    setLocal(String(value));
  }, [value]);

  function commit(raw: string) {
    const n = parseFloat(raw);
    if (!isNaN(n) && n >= (min ?? 0)) onCommit(n);
    else setLocal(String(value));
  }

  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        min={min}
        step={step}
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
      />
    </div>
  );
}
