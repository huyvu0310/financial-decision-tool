"use client";
import React from "react";
import { formatCurrency } from "@/lib/loan-engine";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentAmount: string;
  nextAmount: string;
  currency: string;
  onConfirm: () => void;
}

/**
 * §27 "Apply to loan" confirmation — old→new amount, extracted from
 * FinancialImpactPanel to keep that file under the line-length guideline
 * (F15d: apply is user-confirmed and reversible, never a silent write).
 */
export function ApplyToLoanDialog({ open, onOpenChange, currentAmount, nextAmount, currency, onConfirm }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Áp dụng số tiền vay mới?</DialogTitle>
        </DialogHeader>
        <div className="space-y-2 py-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Số tiền vay hiện tại</span>
            <span className="tabular-nums">{formatCurrency(currentAmount, currency)}</span>
          </div>
          <div className="flex items-center justify-between font-semibold">
            <span>Số tiền vay mới</span>
            <span className="tabular-nums text-success">{formatCurrency(nextAmount, currency)}</span>
          </div>
          <p className="pt-2 text-xs text-muted-foreground">
            Có thể hoàn tác (khôi phục số tiền vay hiện tại) bất cứ lúc nào bằng nút &quot;Hoàn tác&quot;.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Hủy</Button>
          <Button
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            Xác nhận áp dụng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
