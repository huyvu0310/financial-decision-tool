"use client";
import React from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { EarlyWithdrawalRuleKind } from "@/lib/savings-engine";
import { RULE_KIND_LABELS } from "./savings-labels";

export interface RuleFieldsState {
  ruleKind: EarlyWithdrawalRuleKind;
  demandRate: string;
  fixedPenaltyPercent: string;
  customLostInterest: string;
}

interface Props {
  value: RuleFieldsState;
  onChange: (patch: Partial<RuleFieldsState>) => void;
}

/**
 * Early-withdrawal rule sub-form for {@link SavingsAccountForm} — extracted to
 * keep the parent file under the ~200-line guideline. Conditional fields per
 * `ruleKind`; `demandRate` applies to every kind (it also prices the
 * auto-renew past-maturity cost calc, see EarlyWithdrawalRule doc comment).
 */
export function SavingsWithdrawalRuleFields({ value, onChange }: Props) {
  return (
    <div className="rounded-xl border border-border bg-muted p-4 space-y-3">
      <div className="space-y-2">
        <Label htmlFor="sv-rule-kind">Quy tắc rút trước hạn</Label>
        <Select
          value={value.ruleKind}
          onValueChange={(v) => onChange({ ruleKind: v as EarlyWithdrawalRuleKind })}
        >
          <SelectTrigger id="sv-rule-kind"><SelectValue /></SelectTrigger>
          <SelectContent>
            {Object.entries(RULE_KIND_LABELS).map(([k, label]) => (
              <SelectItem key={k} value={k}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {value.ruleKind === "fixed-penalty" && (
        <div className="space-y-2">
          <Label htmlFor="sv-penalty">Phí phạt (% trên gốc rút)</Label>
          <Input
            id="sv-penalty"
            type="number"
            min={0}
            max={100}
            step={0.1}
            value={value.fixedPenaltyPercent}
            onChange={(e) => onChange({ fixedPenaltyPercent: e.target.value })}
          />
        </div>
      )}

      {value.ruleKind === "custom" && (
        <div className="space-y-2">
          <Label htmlFor="sv-custom">Chi phí mất lãi tùy chỉnh (số tiền)</Label>
          <Input
            id="sv-custom"
            placeholder="Ví dụ: 2000000"
            value={value.customLostInterest}
            onChange={(e) => onChange({ customLostInterest: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            Sẽ bị giới hạn không vượt quá lãi trọn kỳ hạn dự kiến của sổ.
          </p>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="sv-demand-rate">Lãi suất không kỳ hạn (tùy chọn, mặc định 0.2%/năm)</Label>
        <Input
          id="sv-demand-rate"
          type="number"
          min={0}
          max={100}
          step={0.1}
          placeholder="0.2"
          value={value.demandRate}
          onChange={(e) => onChange({ demandRate: e.target.value })}
        />
      </div>
    </div>
  );
}
