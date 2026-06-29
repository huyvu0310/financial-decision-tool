"use client";
import React, { useState } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Plus, Trash2 } from "lucide-react";
import { sanitizeMoneyInput } from "@/lib/loan-engine";
import type { Strategy, StrategyType, EarlyRepayment } from "@/lib/loan-engine";

interface Props {
  value: Strategy;
  onChange: (s: Strategy) => void;
}

/**
 * Strategy editor — renders different fields per StrategyType.
 * All StrategyType variants handled: none, fixed-annual, bonus, threshold, lump-after-years.
 */
export function StrategyEditor({ value, onChange }: Props) {
  const [bonusDate, setBonusDate] = useState("");
  const [bonusAmount, setBonusAmount] = useState("");

  function setType(t: StrategyType) {
    onChange({ type: t });
  }

  function patch(partial: Partial<Strategy>) {
    onChange({ ...value, ...partial });
  }

  function addBonus() {
    const clean = sanitizeMoneyInput(bonusAmount);
    if (!bonusDate || clean === null || parseFloat(clean) <= 0) return;
    const rep: EarlyRepayment = {
      id: `bonus-${Date.now()}`,
      date: bonusDate,
      amount: clean,
    };
    patch({ repayments: [...(value.repayments ?? []), rep] });
    setBonusDate("");
    setBonusAmount("");
  }

  function removeBonus(id: string) {
    patch({ repayments: (value.repayments ?? []).filter((r) => r.id !== id) });
  }

  return (
    <div className="space-y-3">
      {/* Strategy type selector */}
      <div className="space-y-1">
        <Label htmlFor="strategy-type">Strategy Type</Label>
        <Select value={value.type} onValueChange={(v) => setType(v as StrategyType)}>
          <SelectTrigger id="strategy-type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No Repayment</SelectItem>
            <SelectItem value="fixed-annual">Fixed Annual</SelectItem>
            <SelectItem value="bonus">Bonus (explicit dates)</SelectItem>
            <SelectItem value="threshold">Threshold (savings-based)</SelectItem>
            <SelectItem value="lump-after-years">Lump Sum After N Years</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* fixed-annual fields */}
      {value.type === "fixed-annual" && (
        <>
          <div className="space-y-1">
            <Label htmlFor="fa-amount">Annual Amount</Label>
            <Input
              id="fa-amount"
              type="text"
              inputMode="numeric"
              placeholder="e.g. 50000000"
              value={value.amount ?? ""}
              onChange={(e) => patch({ amount: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="fa-month">Month of Year (optional, 1–12)</Label>
            <Input
              id="fa-month"
              type="number"
              min={1}
              max={12}
              placeholder="e.g. 6"
              value={value.month ?? ""}
              onChange={(e) =>
                patch({ month: e.target.value ? parseInt(e.target.value, 10) : undefined })
              }
            />
          </div>
        </>
      )}

      {/* bonus fields */}
      {value.type === "bonus" && (
        <div className="space-y-2">
          <Label>Bonus Repayments</Label>
          {(value.repayments ?? []).map((r) => (
            <div key={r.id} className="flex items-center gap-2 text-sm">
              <span className="tabular-nums text-muted-foreground w-28">{r.date}</span>
              <span className="tabular-nums flex-1">{r.amount}</span>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-destructive"
                onClick={() => removeBonus(r.id)}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          ))}
          <div className="flex gap-2">
            <Input
              type="date"
              className="flex-1"
              value={bonusDate}
              onChange={(e) => setBonusDate(e.target.value)}
            />
            <Input
              type="text"
              inputMode="numeric"
              placeholder="Amount"
              className="flex-1"
              value={bonusAmount}
              onChange={(e) => setBonusAmount(e.target.value)}
            />
            <Button size="icon" variant="outline" onClick={addBonus}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* threshold fields */}
      {value.type === "threshold" && (
        <>
          <div className="space-y-1">
            <Label htmlFor="th-monthly">Monthly Savings</Label>
            <Input
              id="th-monthly"
              type="text"
              inputMode="numeric"
              placeholder="e.g. 20000000"
              value={value.monthlySavings ?? ""}
              onChange={(e) => patch({ monthlySavings: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="th-threshold">Trigger Threshold</Label>
            <Input
              id="th-threshold"
              type="text"
              inputMode="numeric"
              placeholder="e.g. 300000000"
              value={value.threshold ?? ""}
              onChange={(e) => patch({ threshold: e.target.value })}
            />
          </div>
        </>
      )}

      {/* lump-after-years fields */}
      {value.type === "lump-after-years" && (
        <>
          <div className="space-y-1">
            <Label htmlFor="lump-amount">Lump Sum Amount</Label>
            <Input
              id="lump-amount"
              type="text"
              inputMode="numeric"
              placeholder="e.g. 500000000"
              value={value.amount ?? ""}
              onChange={(e) => patch({ amount: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="lump-years">After N Years</Label>
            <Input
              id="lump-years"
              type="number"
              min={1}
              placeholder="e.g. 5"
              value={value.afterYears ?? ""}
              onChange={(e) =>
                patch({ afterYears: e.target.value ? parseInt(e.target.value, 10) : undefined })
              }
            />
          </div>
        </>
      )}
    </div>
  );
}
