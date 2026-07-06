"use client";
import React from "react";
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
import { sanitizeMoneyInput, formatCurrency } from "@/lib/loan-engine";
import { useLoanStore } from "@/store/use-loan-store";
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
  const currency = useLoanStore((s) => s.config.currency);

  function setType(t: StrategyType) {
    onChange({ type: t });
  }

  function patch(partial: Partial<Strategy>) {
    onChange({ ...value, ...partial });
  }

  // Bonus rows are edited directly in `repayments` — no separate commit step,
  // so a typed-but-not-added entry can never be silently lost.
  function addBonusRow() {
    const rep: EarlyRepayment = {
      id: `bonus-${Date.now()}-${(value.repayments ?? []).length}`,
      date: "",
      amount: "",
    };
    patch({ repayments: [...(value.repayments ?? []), rep] });
  }

  function updateBonusRow(id: string, partial: Partial<EarlyRepayment>) {
    patch({
      repayments: (value.repayments ?? []).map((r) =>
        r.id === id ? { ...r, ...partial } : r,
      ),
    });
  }

  function removeBonus(id: string) {
    patch({ repayments: (value.repayments ?? []).filter((r) => r.id !== id) });
  }

  return (
    <div className="space-y-3">
      {/* Strategy type selector */}
      <div className="space-y-1">
        <Label htmlFor="strategy-type">Loại chiến lược</Label>
        <Select value={value.type} onValueChange={(v) => setType(v as StrategyType)}>
          <SelectTrigger id="strategy-type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Không trả trước</SelectItem>
            <SelectItem value="fixed-monthly">Cố định hàng tháng</SelectItem>
            <SelectItem value="fixed-annual">Cố định hàng năm</SelectItem>
            <SelectItem value="bonus">Tiền thưởng (ngày cụ thể)</SelectItem>
            <SelectItem value="threshold">Theo ngưỡng (dựa trên tiết kiệm)</SelectItem>
            <SelectItem value="lump-after-years">Trả một lần sau N năm</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* fixed-monthly fields */}
      {value.type === "fixed-monthly" && (
        <div className="space-y-1">
          <Label htmlFor="fm-amount">Số tiền trả hàng tháng</Label>
          <Input
            id="fm-amount"
            type="text"
            inputMode="numeric"
            placeholder="Ví dụ: 10000000 (chỉ nhập chữ số)"
            value={value.monthlyPayment ?? ""}
            onChange={(e) => patch({ monthlyPayment: e.target.value })}
          />
          {value.monthlyPayment ? (
            <p className="text-xs font-medium text-primary">
              = {formatCurrency(sanitizeMoneyInput(value.monthlyPayment) ?? "0", currency)}/tháng
            </p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Phần vượt quá khoản trả theo lịch của ngân hàng sẽ được dùng để trả bớt gốc mỗi tháng.
            Nhập số tiền dạng chữ số liền (vd: 100000000), không dùng dấu chấm/phẩy.
          </p>
        </div>
      )}

      {/* fixed-annual fields */}
      {value.type === "fixed-annual" && (
        <>
          <div className="space-y-1">
            <Label htmlFor="fa-amount">Số tiền hàng năm</Label>
            <Input
              id="fa-amount"
              type="text"
              inputMode="numeric"
              placeholder="Ví dụ: 50000000"
              value={value.amount ?? ""}
              onChange={(e) => patch({ amount: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="fa-month">Tháng trong năm (tùy chọn, 1–12)</Label>
            <Input
              id="fa-month"
              type="number"
              min={1}
              max={12}
              placeholder="Ví dụ: 6"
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
          <Label>Các khoản trả từ tiền thưởng</Label>
          {(value.repayments ?? []).map((r) => (
            <div key={r.id} className="flex items-center gap-2">
              <Input
                type="date"
                className="flex-1"
                value={r.date}
                onChange={(e) => updateBonusRow(r.id, { date: e.target.value })}
              />
              <Input
                type="text"
                inputMode="numeric"
                placeholder="Số tiền (vd: 100000000)"
                className="flex-1"
                value={r.amount}
                onChange={(e) => updateBonusRow(r.id, { amount: e.target.value })}
              />
              <Button
                size="icon"
                variant="ghost"
                className="h-9 w-9 text-destructive shrink-0"
                onClick={() => removeBonus(r.id)}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          ))}
          <Button size="sm" variant="outline" onClick={addBonusRow}>
            <Plus className="h-4 w-4 mr-1" /> Thêm đợt trả thưởng
          </Button>
          <p className="text-xs text-muted-foreground">
            Nhập ngày và số tiền cho từng đợt nhận thưởng. Mỗi dòng được lưu ngay.
          </p>
        </div>
      )}

      {/* threshold fields */}
      {value.type === "threshold" && (
        <>
          <div className="space-y-1">
            <Label htmlFor="th-monthly">Tiết kiệm hàng tháng</Label>
            <Input
              id="th-monthly"
              type="text"
              inputMode="numeric"
              placeholder="Ví dụ: 20000000"
              value={value.monthlySavings ?? ""}
              onChange={(e) => patch({ monthlySavings: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="th-threshold">Ngưỡng kích hoạt</Label>
            <Input
              id="th-threshold"
              type="text"
              inputMode="numeric"
              placeholder="Ví dụ: 300000000"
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
            <Label htmlFor="lump-amount">Số tiền trả một lần</Label>
            <Input
              id="lump-amount"
              type="text"
              inputMode="numeric"
              placeholder="Ví dụ: 500000000"
              value={value.amount ?? ""}
              onChange={(e) => patch({ amount: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="lump-years">Sau N năm</Label>
            <Input
              id="lump-years"
              type="number"
              min={1}
              placeholder="Ví dụ: 5"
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
