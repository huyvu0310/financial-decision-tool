"use client";
import React, { useState } from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { useHydrated } from "@/store/use-derived";
import { useDerivedHousePlan } from "@/store/use-derived-house-plan";
import {
  sanitizeMoneyInput, clampDecimal, clampNumber, MAX_AMOUNT, toDec, fromDec,
} from "@/lib/loan-engine";
import type { RepaymentMethod } from "@/lib/loan-engine";
import type { HousePlanInputs } from "@/lib/savings-engine";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle } from "lucide-react";
import { HousePlanCashflowTable } from "./house-plan-cashflow-table";
import { HousePlanNetworthChart } from "./house-plan-networth-chart";
import { HousePlanActions } from "./house-plan-actions";

interface FormState {
  purchasePrice: string;
  downPayment: string;
  purchaseDate: string;
  currentCash: string;
  monthlyIncome: string;
  monthlyExpenses: string;
  horizonMonths: string;
  emergencyFundMonths: string;
  termYears: string;
  interestRate: string;
  repaymentMethod: RepaymentMethod;
  bonusAmount: string;
  bonusDate: string;
  raiseAmount: string;
  raiseDate: string;
  investmentBalance: string;
  investmentReturnPct: string;
}

function toFormState(hp: HousePlanInputs): FormState {
  return {
    purchasePrice: hp.purchasePrice,
    downPayment: hp.downPayment,
    purchaseDate: hp.purchaseDate,
    currentCash: hp.currentCash,
    monthlyIncome: hp.monthlyIncome,
    monthlyExpenses: hp.monthlyExpenses,
    horizonMonths: String(hp.horizonMonths),
    emergencyFundMonths: String(hp.emergencyFundMonths ?? 6),
    termYears: String(hp.mortgage.termYears),
    interestRate: String(hp.mortgage.interestRate),
    repaymentMethod: hp.mortgage.repaymentMethod,
    bonusAmount: hp.expectedBonus?.amount ?? "",
    bonusDate: hp.expectedBonus?.date ?? "",
    raiseAmount: hp.salaryIncrease?.amount ?? "",
    raiseDate: hp.salaryIncrease?.effectiveDate ?? "",
    investmentBalance: hp.investmentPortfolio?.balance ?? "",
    investmentReturnPct: hp.investmentPortfolio?.annualReturnPct !== undefined
      ? String(hp.investmentPortfolio.annualReturnPct)
      : "",
  };
}

/** Money-string → clamped decimal string; falls back to "0" on unparsable input. */
function money(raw: string): string {
  const clean = sanitizeMoneyInput(raw);
  return fromDec(clampDecimal(toDec(clean ?? "0"), 0, MAX_AMOUNT));
}

function buildPatch(f: FormState, fallbackPurchaseDate: string): Partial<HousePlanInputs> {
  const bonusAmt = sanitizeMoneyInput(f.bonusAmount);
  const expectedBonus =
    bonusAmt && f.bonusDate ? { amount: money(f.bonusAmount), date: f.bonusDate } : undefined;

  const raiseAmt = sanitizeMoneyInput(f.raiseAmount);
  const salaryIncrease =
    raiseAmt && f.raiseDate ? { amount: money(f.raiseAmount), effectiveDate: f.raiseDate } : undefined;

  const investAmt = sanitizeMoneyInput(f.investmentBalance);
  const investmentPortfolio = investAmt
    ? { balance: money(f.investmentBalance), annualReturnPct: clampNumber(parseFloat(f.investmentReturnPct) || 0, 0, 100) }
    : undefined;

  const purchasePrice = money(f.purchasePrice);
  // L-3: down payment can never exceed the purchase price (matches the
  // import validator in json-state.ts).
  const downPayment = fromDec(clampDecimal(toDec(money(f.downPayment)), 0, toDec(purchasePrice)));

  return {
    purchasePrice,
    downPayment,
    purchaseDate: f.purchaseDate || fallbackPurchaseDate,
    currentCash: money(f.currentCash),
    monthlyIncome: money(f.monthlyIncome),
    monthlyExpenses: money(f.monthlyExpenses),
    horizonMonths: clampNumber(parseInt(f.horizonMonths, 10) || 1, 1, 600),
    emergencyFundMonths: clampNumber(parseInt(f.emergencyFundMonths, 10) || 0, 0, 60),
    mortgage: {
      termYears: clampNumber(parseInt(f.termYears, 10) || 1, 1, 50),
      interestRate: clampNumber(parseFloat(f.interestRate) || 0, 0, 100),
      repaymentMethod: f.repaymentMethod,
    },
    expectedBonus,
    salaryIncrease,
    investmentPortfolio,
  };
}

/**
 * §28 House Purchase Planner — input form + orchestration shell. All
 * calculation lives in `planHousePurchase` (via `useDerivedHousePlan`); this
 * component only collects inputs and renders the derived outputs.
 */
export function HousePurchasePlanner() {
  const hydrated = useHydrated();
  const housePlan = useLoanStore((s) => s.housePlan);
  const setHousePlan = useLoanStore((s) => s.setHousePlan);
  const { plan, error } = useDerivedHousePlan();

  const [form, setForm] = useState<FormState>(() => toFormState(housePlan));

  if (!hydrated) {
    return <div className="h-40 animate-pulse rounded bg-muted" />;
  }

  function patch(p: Partial<FormState>) {
    setForm((f) => ({ ...f, ...p }));
  }

  function commit(p: Partial<FormState> = {}) {
    const next = { ...form, ...p };
    setForm(next);
    setHousePlan(buildPatch(next, housePlan.purchaseDate));
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="font-bold text-base">Kế hoạch mua nhà (§28)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Giá mua nhà" id="hp-price" value={form.purchasePrice} onChange={(v) => patch({ purchasePrice: v })} onBlur={() => commit()} />
            <Field label="Số tiền trả trước" id="hp-down" value={form.downPayment} onChange={(v) => patch({ downPayment: v })} onBlur={() => commit()} />
            <div className="space-y-2">
              <Label htmlFor="hp-date">Ngày dự kiến mua</Label>
              <Input id="hp-date" type="date" value={form.purchaseDate} onChange={(e) => patch({ purchaseDate: e.target.value })} onBlur={() => commit()} />
            </div>
            <Field label="Tiền mặt hiện có" id="hp-cash" value={form.currentCash} onChange={(v) => patch({ currentCash: v })} onBlur={() => commit()} />
            <Field label="Thu nhập hàng tháng" id="hp-income" value={form.monthlyIncome} onChange={(v) => patch({ monthlyIncome: v })} onBlur={() => commit()} />
            <Field label="Chi phí sinh hoạt/tháng" id="hp-expenses" value={form.monthlyExpenses} onChange={(v) => patch({ monthlyExpenses: v })} onBlur={() => commit()} />
            <div className="space-y-2">
              <Label htmlFor="hp-horizon">Thời gian dự phóng (tháng, tối đa 600)</Label>
              <Input id="hp-horizon" type="number" min={1} max={600} value={form.horizonMonths} onChange={(e) => patch({ horizonMonths: e.target.value })} onBlur={() => commit()} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="hp-emergency">Quỹ dự phòng (số tháng chi phí)</Label>
              <Input id="hp-emergency" type="number" min={0} max={60} value={form.emergencyFundMonths} onChange={(e) => patch({ emergencyFundMonths: e.target.value })} onBlur={() => commit()} />
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <h4 className="mb-3 text-sm font-semibold text-foreground">Khoản vay thế chấp</h4>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="hp-term">Thời hạn vay (năm)</Label>
                <Input id="hp-term" type="number" min={1} max={50} value={form.termYears} onChange={(e) => patch({ termYears: e.target.value })} onBlur={() => commit()} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="hp-rate">Lãi suất (%/năm)</Label>
                <Input id="hp-rate" type="number" min={0} max={100} step={0.1} value={form.interestRate} onChange={(e) => patch({ interestRate: e.target.value })} onBlur={() => commit()} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="hp-method">Phương thức trả</Label>
                <Select value={form.repaymentMethod} onValueChange={(v) => commit({ repaymentMethod: v as RepaymentMethod })}>
                  <SelectTrigger id="hp-method"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="emi">Trả góp đều/EMI</SelectItem>
                    <SelectItem value="equal-principal">Gốc đều</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <h4 className="mb-3 text-sm font-semibold text-foreground">
              Thưởng, tăng lương &amp; đầu tư (tùy chọn — để trống để bỏ qua)
            </h4>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Số tiền thưởng" id="hp-bonus-amt" value={form.bonusAmount} onChange={(v) => patch({ bonusAmount: v })} onBlur={() => commit()} />
              <div className="space-y-2">
                <Label htmlFor="hp-bonus-date">Ngày nhận thưởng</Label>
                <Input id="hp-bonus-date" type="date" value={form.bonusDate} onChange={(e) => patch({ bonusDate: e.target.value })} onBlur={() => commit()} />
              </div>
              <div />
              <Field label="Mức tăng lương/tháng" id="hp-raise-amt" value={form.raiseAmount} onChange={(v) => patch({ raiseAmount: v })} onBlur={() => commit()} />
              <div className="space-y-2">
                <Label htmlFor="hp-raise-date">Ngày tăng lương có hiệu lực</Label>
                <Input id="hp-raise-date" type="date" value={form.raiseDate} onChange={(e) => patch({ raiseDate: e.target.value })} onBlur={() => commit()} />
              </div>
              <div />
              <Field label="Số dư danh mục đầu tư" id="hp-inv-balance" value={form.investmentBalance} onChange={(v) => patch({ investmentBalance: v })} onBlur={() => commit()} />
              <div className="space-y-2">
                <Label htmlFor="hp-inv-return">Lợi suất kỳ vọng (%/năm)</Label>
                <Input id="hp-inv-return" type="number" min={0} max={100} step={0.1} value={form.investmentReturnPct} onChange={(e) => patch({ investmentReturnPct: e.target.value })} onBlur={() => commit()} />
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{error.message}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {plan && (
        <>
          <HousePlanNetworthChart />
          <HousePlanCashflowTable />
          <HousePlanActions />
        </>
      )}
    </div>
  );
}

function Field({
  label, id, value, onChange, onBlur,
}: { label: string; id: string; value: string; onChange: (v: string) => void; onBlur: () => void }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
    </div>
  );
}
