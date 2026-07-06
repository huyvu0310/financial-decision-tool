"use client";
import React, { useState } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DialogFooter } from "@/components/ui/dialog";
import { sanitizeMoneyInput, clampNumber, clampDecimal, MAX_AMOUNT, toDec, fromDec } from "@/lib/loan-engine";
import { fullTermDays, simpleInterest } from "@/lib/savings-engine";
import type { SavingsAccount, InterestPayout, EarlyWithdrawalRuleKind } from "@/lib/savings-engine";
import { PAYOUT_LABELS } from "./savings-labels";
import { SavingsWithdrawalRuleFields } from "./savings-withdrawal-rule-fields";

interface FormState {
  name: string;
  bank: string;
  principal: string;
  interestRate: string;
  depositDate: string;
  maturityDate: string;
  interestPayout: InterestPayout;
  autoRenew: boolean;
  ruleKind: EarlyWithdrawalRuleKind;
  demandRate: string;
  fixedPenaltyPercent: string;
  customLostInterest: string;
}

const today = new Date().toISOString().slice(0, 10);

const EMPTY_FORM: FormState = {
  name: "",
  bank: "",
  principal: "",
  interestRate: "6",
  depositDate: today,
  maturityDate: "",
  interestPayout: "at-maturity",
  autoRenew: false,
  ruleKind: "lose-all-interest",
  demandRate: "",
  fixedPenaltyPercent: "",
  customLostInterest: "",
};

function toFormState(account: SavingsAccount): FormState {
  const rule = account.earlyWithdrawalRule;
  return {
    name: account.name ?? "",
    bank: account.bank ?? "",
    principal: account.principal,
    interestRate: String(account.interestRate),
    depositDate: account.depositDate,
    maturityDate: account.maturityDate,
    interestPayout: account.interestPayout,
    autoRenew: account.autoRenew,
    ruleKind: rule.kind,
    demandRate: rule.demandRate !== undefined ? String(rule.demandRate) : "",
    fixedPenaltyPercent: rule.fixedPenaltyPercent !== undefined ? String(rule.fixedPenaltyPercent) : "",
    customLostInterest: rule.customLostInterest ?? "",
  };
}

interface Props {
  initial: SavingsAccount | null;
  onSubmit: (data: Omit<SavingsAccount, "id">) => void;
  onCancel: () => void;
}

/**
 * Controlled form for all SavingsAccount fields (§23). Numeric caps are
 * CLAMPED silently on submit (F10); temporal order (maturity > deposit) is a
 * hard BLOCK with an inline error (F5) — the two failure modes are handled
 * differently on purpose per the phase spec.
 */
export function SavingsAccountForm({ initial, onSubmit, onCancel }: Props) {
  const [form, setForm] = useState<FormState>(initial ? toFormState(initial) : EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);

  function patch(p: Partial<FormState>) {
    setForm((f) => ({ ...f, ...p }));
  }

  function handleSubmit() {
    const principal = sanitizeMoneyInput(form.principal);
    if (principal === null || parseFloat(principal) <= 0) {
      setError("Số tiền gốc phải là số dương.");
      return;
    }
    if (!form.depositDate || !form.maturityDate) {
      setError("Ngày gửi và ngày đáo hạn là bắt buộc.");
      return;
    }
    if (!(form.maturityDate > form.depositDate)) {
      setError("Ngày đáo hạn phải sau ngày gửi.");
      return;
    }

    const clampedPrincipal = fromDec(clampDecimal(toDec(principal), 0, MAX_AMOUNT));
    const interestRate = clampNumber(parseFloat(form.interestRate) || 0, 0, 100);

    const rule: SavingsAccount["earlyWithdrawalRule"] = { kind: form.ruleKind };
    if (form.demandRate.trim() !== "") {
      rule.demandRate = clampNumber(parseFloat(form.demandRate) || 0, 0, 100);
    }
    if (form.ruleKind === "fixed-penalty") {
      rule.fixedPenaltyPercent = clampNumber(parseFloat(form.fixedPenaltyPercent) || 0, 0, 100);
    }
    if (form.ruleKind === "custom") {
      const custom = sanitizeMoneyInput(form.customLostInterest);
      if (custom === null) {
        setError("Chi phí mất lãi tùy chỉnh phải là một số.");
        return;
      }
      // Cap at the account's own expected full-term interest (F10 — a value
      // larger than that is phantom money, never economically real).
      const maxLostInterest = simpleInterest(
        toDec(clampedPrincipal),
        interestRate,
        fullTermDays({ depositDate: form.depositDate, maturityDate: form.maturityDate } as SavingsAccount),
      );
      rule.customLostInterest = fromDec(clampDecimal(toDec(custom), 0, maxLostInterest));
    }

    setError(null);
    onSubmit({
      name: form.name.trim() || undefined,
      bank: form.bank.trim() || undefined,
      principal: clampedPrincipal,
      interestRate,
      depositDate: form.depositDate,
      maturityDate: form.maturityDate,
      interestPayout: form.interestPayout,
      autoRenew: form.autoRenew,
      earlyWithdrawalRule: rule,
    });
  }

  return (
    <div className="space-y-4 py-2">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="sv-name">Tên sổ (tùy chọn)</Label>
          <Input id="sv-name" value={form.name} onChange={(e) => patch({ name: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="sv-bank">Ngân hàng (tùy chọn)</Label>
          <Input id="sv-bank" value={form.bank} onChange={(e) => patch({ bank: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="sv-principal">Số tiền gốc</Label>
          <Input
            id="sv-principal"
            placeholder="Ví dụ: 100000000"
            value={form.principal}
            onChange={(e) => patch({ principal: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="sv-rate">Lãi suất (%/năm)</Label>
          <Input
            id="sv-rate"
            type="number"
            min={0}
            max={100}
            step={0.1}
            value={form.interestRate}
            onChange={(e) => patch({ interestRate: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="sv-deposit">Ngày gửi</Label>
          <Input
            id="sv-deposit"
            type="date"
            value={form.depositDate}
            onChange={(e) => patch({ depositDate: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="sv-maturity">Ngày đáo hạn</Label>
          <Input
            id="sv-maturity"
            type="date"
            value={form.maturityDate}
            onChange={(e) => patch({ maturityDate: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="sv-payout">Kỳ trả lãi</Label>
          <Select value={form.interestPayout} onValueChange={(v) => patch({ interestPayout: v as InterestPayout })}>
            <SelectTrigger id="sv-payout"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(PAYOUT_LABELS).map(([k, label]) => (
                <SelectItem key={k} value={k}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="sv-auto-renew">Tự động tái tục</Label>
          <Select value={form.autoRenew ? "yes" : "no"} onValueChange={(v) => patch({ autoRenew: v === "yes" })}>
            <SelectTrigger id="sv-auto-renew"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="no">Không</SelectItem>
              <SelectItem value="yes">Có</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <SavingsWithdrawalRuleFields
        value={{
          ruleKind: form.ruleKind,
          demandRate: form.demandRate,
          fixedPenaltyPercent: form.fixedPenaltyPercent,
          customLostInterest: form.customLostInterest,
        }}
        onChange={patch}
      />

      {error && <p className="text-sm text-destructive">{error}</p>}

      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>Hủy</Button>
        <Button onClick={handleSubmit}>{initial ? "Lưu thay đổi" : "Thêm sổ"}</Button>
      </DialogFooter>
    </div>
  );
}
