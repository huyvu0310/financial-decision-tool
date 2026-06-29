"use client";
import React from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { sanitizeMoneyInput } from "@/lib/loan-engine";
import type { RepaymentMethod, RecalcMode } from "@/lib/loan-engine";

/**
 * Loan config form — amount, startDate, termYears, repaymentMethod, currency, recalcMode.
 * Wires to useLoanStore.setConfig. Validates at boundary: positive amounts, term > 0.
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
      setAmountError("Amount must be a positive number");
      return;
    }
    setAmountError(null);
    setConfig({ amount: clean });
  }

  function commitTerm(raw: string) {
    const n = parseInt(raw, 10);
    if (!raw.trim() || isNaN(n) || n <= 0) {
      setTermError("Term must be a positive integer");
      return;
    }
    setTermError(null);
    setConfig({ termYears: n });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Loan Details</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Principal Amount */}
        <div className="space-y-1">
          <Label htmlFor="loan-amount">Principal Amount</Label>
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
        <div className="space-y-1">
          <Label htmlFor="currency">Currency</Label>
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
        <div className="space-y-1">
          <Label htmlFor="start-date">Start Date</Label>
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
        <div className="space-y-1">
          <Label htmlFor="term-years">Term (Years)</Label>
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
        <div className="space-y-1">
          <Label htmlFor="repayment-method">Repayment Method</Label>
          <Select
            value={config.repaymentMethod}
            onValueChange={(v) => setConfig({ repaymentMethod: v as RepaymentMethod })}
          >
            <SelectTrigger id="repayment-method">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="emi">EMI (Equal Monthly Installment)</SelectItem>
              <SelectItem value="equal-principal">Equal Principal</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Recalc Mode */}
        <div className="space-y-1">
          <Label htmlFor="recalc-mode">Early Repayment Effect</Label>
          <Select
            value={config.recalcMode}
            onValueChange={(v) => setConfig({ recalcMode: v as RecalcMode })}
          >
            <SelectTrigger id="recalc-mode">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="reduce-term">Reduce Term</SelectItem>
              <SelectItem value="reduce-payment">Reduce Payment</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}
