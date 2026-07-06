"use client";
import React, { useState } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { sanitizeMoneyInput, clampDecimal, MAX_AMOUNT, toDec, fromDec, toISODate } from "@/lib/loan-engine";
import type { CashRequirement } from "@/lib/savings-engine";

interface FormState {
  name: string;
  amount: string;
  requiredByDate: string;
}

const today = () => toISODate(new Date());

function toFormState(req: CashRequirement): FormState {
  return { name: req.name ?? "", amount: req.amount, requiredByDate: req.requiredByDate };
}

interface Props {
  initial: CashRequirement | null;
  onSubmit: (data: Omit<CashRequirement, "id">) => void;
  onCancel: () => void;
}

/**
 * Controlled form for a §24 cash requirement. `requiredByDate` in the past
 * is a NON-BLOCKING warning (F5) — the user may be recording a need that
 * already passed; amount is clamped (not blocked) to the shared cap (F10).
 */
export function CashRequirementForm({ initial, onSubmit, onCancel }: Props) {
  const [form, setForm] = useState<FormState>(
    initial ? toFormState(initial) : { name: "", amount: "", requiredByDate: today() },
  );
  const [error, setError] = useState<string | null>(null);

  function patch(p: Partial<FormState>) {
    setForm((f) => ({ ...f, ...p }));
  }

  function handleSubmit() {
    const amount = sanitizeMoneyInput(form.amount);
    if (amount === null || parseFloat(amount) <= 0) {
      setError("Số tiền phải là số dương.");
      return;
    }
    if (!form.requiredByDate) {
      setError("Ngày cần tiền là bắt buộc.");
      return;
    }
    setError(null);
    onSubmit({
      name: form.name.trim() || undefined,
      amount: fromDec(clampDecimal(toDec(amount), 0, MAX_AMOUNT)),
      requiredByDate: form.requiredByDate,
    });
  }

  const isPast = form.requiredByDate !== "" && form.requiredByDate < today();

  return (
    <div className="space-y-4 py-2">
      <div className="space-y-2">
        <Label htmlFor="cr-name">Mục đích (tùy chọn)</Label>
        <Input
          id="cr-name"
          placeholder="Ví dụ: Trả trước mua nhà"
          value={form.name}
          onChange={(e) => patch({ name: e.target.value })}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="cr-amount">Số tiền cần</Label>
        <Input
          id="cr-amount"
          placeholder="Ví dụ: 400000000"
          value={form.amount}
          onChange={(e) => patch({ amount: e.target.value })}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="cr-date">Ngày cần tiền</Label>
        <Input
          id="cr-date"
          type="date"
          value={form.requiredByDate}
          onChange={(e) => patch({ requiredByDate: e.target.value })}
        />
        {isPast && (
          <p className="text-xs text-warning-foreground">
            Ngày này đã ở trong quá khứ — kiểm tra lại nếu đây không phải nhu cầu đã qua.
          </p>
        )}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>Hủy</Button>
        <Button onClick={handleSubmit}>{initial ? "Lưu thay đổi" : "Thêm nhu cầu"}</Button>
      </DialogFooter>
    </div>
  );
}
