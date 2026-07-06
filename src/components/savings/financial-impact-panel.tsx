"use client";
import React, { useState } from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { useHydrated } from "@/store/use-derived";
import { useDerivedSavings } from "@/store/use-derived-savings";
import { formatCurrency, sanitizeMoneyInput, clampDecimal, MAX_AMOUNT, toDec, fromDec } from "@/lib/loan-engine";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { ApplyToLoanDialog } from "./apply-to-loan-dialog";

/**
 * §27 financial-impact panel — the single write-point from savings into the
 * loan config. purchasePrice/downPayment are the persisted `housePlan` slice
 * (F9, single source — never a transient pick). "Apply" snapshots the
 * pre-apply loan amount for one-click revert (F15d) and flags staleness if
 * the plan has since changed.
 */
export function FinancialImpactPanel() {
  const hydrated = useHydrated();
  const currency = useLoanStore((s) => s.config.currency);
  const configAmount = useLoanStore((s) => s.config.amount);
  const setConfig = useLoanStore((s) => s.setConfig);
  const housePlan = useLoanStore((s) => s.housePlan);
  const setHousePlan = useLoanStore((s) => s.setHousePlan);
  const { financialImpact, downPaymentRequirement } = useDerivedSavings();

  const [priceInput, setPriceInput] = useState(housePlan.purchasePrice);
  const [downInput, setDownInput] = useState(housePlan.downPayment);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!hydrated) {
    return <div className="h-40 animate-pulse rounded bg-muted" />;
  }

  function commitPrice(raw: string) {
    const clean = sanitizeMoneyInput(raw);
    if (clean === null) return;
    setHousePlan({ purchasePrice: fromDec(clampDecimal(toDec(clean), 0, MAX_AMOUNT)) });
  }

  function commitDownPayment(raw: string) {
    const clean = sanitizeMoneyInput(raw);
    if (clean === null) return;
    setHousePlan({ downPayment: fromDec(clampDecimal(toDec(clean), 0, MAX_AMOUNT)) });
  }

  function handleApplyConfirmed() {
    if (!financialImpact) return;
    setConfig({ amount: financialImpact.loanAmountNeeded });
    setHousePlan({
      preApplyLoanAmount: configAmount,
      appliedLoanAmount: financialImpact.loanAmountNeeded,
    });
  }

  function handleRevert() {
    if (housePlan.preApplyLoanAmount === undefined) return;
    setConfig({ amount: housePlan.preApplyLoanAmount });
    setHousePlan({ preApplyLoanAmount: undefined, appliedLoanAmount: undefined });
  }

  const isStale =
    housePlan.appliedLoanAmount !== undefined &&
    financialImpact !== null &&
    financialImpact.loanAmountNeeded !== housePlan.appliedLoanAmount;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="font-bold text-base">Tác động tài chính (§27)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="fi-price">Giá mua nhà</Label>
            <Input
              id="fi-price"
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              onBlur={(e) => commitPrice(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="fi-down">Số tiền trả trước</Label>
            <Input
              id="fi-down"
              value={downInput}
              onChange={(e) => setDownInput(e.target.value)}
              onBlur={(e) => commitDownPayment(e.target.value)}
            />
          </div>
        </div>

        {!downPaymentRequirement || !financialImpact ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Chưa gán nhu cầu tiền mặt cho khoản trả trước nhà. Vào mục &quot;Nhu cầu tiền mặt&quot; và
            bấm &quot;Đặt làm trả trước nhà&quot; trên nhu cầu tương ứng.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <ImpactLine label="Tiền mặt khả dụng" value={financialImpact.availableCash} currency={currency} />
              <ImpactLine label="Trả trước được tài trợ" value={financialImpact.downPaymentFunded} currency={currency} />
              <ImpactLine label="Thiếu trả trước" value={financialImpact.downPaymentShortfall} currency={currency} warn />
              <ImpactLine label="Số tiền cần vay" value={financialImpact.loanAmountNeeded} currency={currency} highlight />
              <ImpactLine label="Trả góp hàng tháng dự kiến" value={financialImpact.projectedMonthlyPayment} currency={currency} />
              <ImpactLine label="Tổng lãi dự kiến" value={financialImpact.projectedTotalInterest} currency={currency} />
              <ImpactLine label="Chi phí rút sổ" value={financialImpact.withdrawalCost} currency={currency} warn />
              <ImpactLine label="Tài sản ròng ước tính" value={financialImpact.netWorth} currency={currency} highlight />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button onClick={() => setConfirmOpen(true)}>Áp dụng vào khoản vay</Button>
              {housePlan.preApplyLoanAmount !== undefined && (
                <Button variant="outline" onClick={handleRevert}>
                  <RotateCcw className="h-4 w-4 mr-1" /> Hoàn tác
                </Button>
              )}
              {isStale && (
                <Badge variant="warning">
                  <AlertTriangle className="h-3 w-3 mr-1" /> Kế hoạch đã thay đổi kể từ lần áp dụng gần nhất
                </Badge>
              )}
            </div>

            <ApplyToLoanDialog
              open={confirmOpen}
              onOpenChange={setConfirmOpen}
              currentAmount={configAmount}
              nextAmount={financialImpact.loanAmountNeeded}
              currency={currency}
              onConfirm={handleApplyConfirmed}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ImpactLine({
  label, value, currency, warn, highlight,
}: { label: string; value: string; currency: string; warn?: boolean; highlight?: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border bg-muted px-4 py-2">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span
        className={`text-sm font-semibold tabular-nums ${
          highlight ? "text-success" : warn ? "text-destructive" : "text-foreground"
        }`}
      >
        {formatCurrency(value, currency)}
      </span>
    </div>
  );
}
