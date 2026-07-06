"use client";
import React from "react";
import { useDerivedLoan, useHydrated } from "@/store/use-derived";
import { useLoanStore } from "@/store/use-loan-store";
import { formatCurrency } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Break-even view — reads from useDerivedLoan().breakEven.
 * Shows: penaltyPaid, monthlyInterestSaved, months, plain-language explanation.
 */
export function BreakEvenView() {
  const hydrated = useHydrated();
  const currency = useLoanStore((s) => s.config.currency);
  const { breakEven } = useDerivedLoan();

  if (!hydrated) {
    return <div className="h-32 animate-pulse rounded bg-muted" />;
  }

  const fmt = (v: { toFixed: () => string }) => formatCurrency(v.toFixed(), currency);
  const penaltyFmt = fmt(breakEven.penaltyPaid);
  const monthlySavedFmt = fmt(breakEven.monthlyInterestSaved);

  let explanation: string;
  if (breakEven.months === null) {
    explanation =
      "Phí phạt không bao giờ được bù lại bằng lãi tiết kiệm — trả nợ trước hạn không hòa vốn trong thời hạn vay.";
  } else if (breakEven.months === 0) {
    explanation = "Không có phí phạt trả trước, nên hòa vốn ngay lập tức.";
  } else {
    explanation = `Sau ${breakEven.months} tháng, lãi tiết kiệm lũy kế vượt quá phí phạt đã trả. Từ thời điểm đó trở đi, mỗi tháng đều là tiết kiệm thuần.`;
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="font-bold text-base">Phân tích điểm hòa vốn</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <MetricBox label="Phí phạt đã trả" value={penaltyFmt} />
          <MetricBox label="Lãi tiết kiệm hàng tháng" value={monthlySavedFmt} />
          <MetricBox
            label="Điểm hòa vốn"
            value={
              breakEven.months === null
                ? "Không bao giờ"
                : breakEven.months === 0
                ? "Ngay lập tức"
                : `${breakEven.months} tháng`
            }
            highlight={breakEven.months !== null}
          />
        </div>
        <div className="rounded-xl border border-border bg-muted p-4">
          <p className="text-sm text-muted-foreground">{explanation}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function MetricBox({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border bg-muted p-4 text-center">
      <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">{label}</p>
      <p className={`text-base font-semibold tabular-nums ${highlight ? "text-success" : "text-foreground"}`}>
        {value}
      </p>
    </div>
  );
}
