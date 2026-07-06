"use client";
import React from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { sanitizeMoneyInput, clampNumber, clampDecimal, toDec, fromDec, MAX_AMOUNT } from "@/lib/loan-engine";
import type { RepaymentMethod, RecalcMode } from "@/lib/loan-engine";

/**
 * Loan config form — amount, startDate, termYears, repaymentMethod, currency, recalcMode.
 * Wires to useLoanStore.setConfig. Validates at boundary: positive amounts, term > 0.
 * F10 High (H-1): amount and termYears are additionally clamped into
 * `[0, MAX_AMOUNT]` / `[1, 50]` — the same bounds enforced on import
 * (`json-state.ts`) and rehydrate (`normalize-persisted-state.ts`) — so a
 * pasted-in absurd value (e.g. termYears "1000000000") can never reach
 * `generateSchedule` and hang the main thread.
 */
export function LoanConfigForm() {
  const config = useLoanStore((s) => s.config);
  const setConfig = useLoanStore((s) => s.setConfig);

  const [amountStr, setAmountStr] = React.useState(config.amount);
  const [amountError, setAmountError] = React.useState<string | null>(null);
  const [termStr, setTermStr] = React.useState(String(config.termYears));
  const [termError, setTermError] = React.useState<string | null>(null);

  // Keep local strings in sync if store resets externally
  React.useEffect(() => { setAmountStr(config.amount); }, [config.amount]);
  React.useEffect(() => { setTermStr(String(config.termYears)); }, [config.termYears]);

  function commitAmount(raw: string) {
    const clean = sanitizeMoneyInput(raw);
    if (clean === null || parseFloat(clean) <= 0) {
      setAmountError("Số tiền phải là số dương");
      return;
    }
    const clamped = fromDec(clampDecimal(toDec(clean), 0, MAX_AMOUNT));
    setAmountError(null);
    setAmountStr(clamped);
    setConfig({ amount: clamped });
  }

  function commitTerm(raw: string) {
    const n = parseInt(raw, 10);
    if (!raw.trim() || isNaN(n) || n <= 0) {
      setTermError("Thời hạn phải là số nguyên dương");
      return;
    }
    const clamped = clampNumber(n, 1, 50);
    setTermError(null);
    setTermStr(String(clamped));
    setConfig({ termYears: clamped });
  }

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="font-bold text-base">Thông tin khoản vay</CardTitle>
      </CardHeader>
      <CardContent>
        {/* Inset well grouping all fields */}
        <div className="rounded-xl border border-border bg-muted p-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
          {/* Principal Amount */}
          <div className="space-y-2">
            <Label htmlFor="loan-amount">Số tiền vay</Label>
            <Input
              id="loan-amount"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              onBlur={(e) => commitAmount(e.target.value)}
              placeholder="1000000000"
            />
            {amountError && <p className="text-xs text-destructive">{amountError}</p>}
          </div>

          {/* Currency */}
          <div className="space-y-2">
            <Label htmlFor="currency">Tiền tệ</Label>
            <Select
              value={config.currency}
              onValueChange={(v) => setConfig({ currency: v })}
            >
              <SelectTrigger id="currency">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="VND">VND</SelectItem>
                <SelectItem value="USD">USD</SelectItem>
                <SelectItem value="EUR">EUR</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Start Date */}
          <div className="space-y-2">
            <Label htmlFor="start-date">Ngày bắt đầu vay</Label>
            <Input
              id="start-date"
              type="date"
              value={config.startDate}
              onChange={(e) => {
                if (e.target.value) setConfig({ startDate: e.target.value });
              }}
            />
          </div>

          {/* Term Years */}
          <div className="space-y-2">
            <Label htmlFor="term-years">Thời hạn vay (Năm)</Label>
            <Input
              id="term-years"
              type="number"
              min={1}
              value={termStr}
              onChange={(e) => setTermStr(e.target.value)}
              onBlur={(e) => commitTerm(e.target.value)}
            />
            {termError && <p className="text-xs text-destructive">{termError}</p>}
          </div>

          {/* Repayment Method */}
          <div className="space-y-2">
            <Label htmlFor="repayment-method">Phương thức trả nợ</Label>
            <Select
              value={config.repaymentMethod}
              onValueChange={(v) => setConfig({ repaymentMethod: v as RepaymentMethod })}
            >
              <SelectTrigger id="repayment-method">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="emi">Trả góp đều/EMI</SelectItem>
                <SelectItem value="equal-principal">Gốc đều</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Recalc Mode */}
          <div className="space-y-2">
            <Label htmlFor="recalc-mode">Phương thức tính lại</Label>
            <Select
              value={config.recalcMode}
              onValueChange={(v) => setConfig({ recalcMode: v as RecalcMode })}
            >
              <SelectTrigger id="recalc-mode">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="reduce-term">Giảm thời hạn vay</SelectItem>
                <SelectItem value="reduce-payment">Giảm số tiền trả hàng tháng</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
