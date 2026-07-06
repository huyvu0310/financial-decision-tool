"use client";
import React from "react";
import type { InvestmentParams, RepayVsInvest } from "@/lib/loan-engine";
import { toRealValue } from "@/lib/loan-engine";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

/**
 * Repay-vs-Invest comparison table + recommendation banner.
 * Split out of `investment-comparison.tsx` to keep that file under the
 * project's file-size guideline. Pure presentation — all math is done by
 * `compareRepayVsInvest` (engine) and `toRealValue` (display-only, F13).
 */
export function InvestmentComparisonTable({
  result,
  params,
  fmt,
}: {
  result: RepayVsInvest;
  params: InvestmentParams;
  fmt: (v: string) => string;
}) {
  const realRepay = toRealValue(result.repay.netWorth, params.inflation, params.horizonYears);
  const realInvest = toRealValue(result.invest.netWorth, params.inflation, params.horizonYears);

  return (
    <>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Chỉ tiêu</TableHead>
              <TableHead className="text-right">Trả nợ trước hạn</TableHead>
              <TableHead className="text-right">Đầu tư thay thế</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="text-sm text-muted-foreground">Lãi đã trả</TableCell>
              <TableCell className="text-right tabular-nums text-sm">{fmt(result.repay.interestPaid)}</TableCell>
              <TableCell className="text-right tabular-nums text-sm">{fmt(result.invest.interestPaid)}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="text-sm text-muted-foreground">Lợi nhuận đầu tư</TableCell>
              <TableCell className="text-right tabular-nums text-sm">{fmt(result.repay.investmentGain)}</TableCell>
              <TableCell className="text-right tabular-nums text-sm">{fmt(result.invest.investmentGain)}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="text-sm text-muted-foreground">Dư nợ</TableCell>
              <TableCell className="text-right tabular-nums text-sm">{fmt(result.repay.loanBalance)}</TableCell>
              <TableCell className="text-right tabular-nums text-sm">{fmt(result.invest.loanBalance)}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="text-sm font-medium">Chênh lệch giá trị ròng</TableCell>
              <TableCell className={`text-right tabular-nums text-sm font-semibold ${result.recommendation === "repay" ? "text-success" : "text-primary"}`}>{fmt(result.repay.netWorth)}</TableCell>
              <TableCell className={`text-right tabular-nums text-sm font-semibold ${result.recommendation === "invest" ? "text-success" : "text-primary"}`}>{fmt(result.invest.netWorth)}</TableCell>
            </TableRow>
            {/* F13 — display-only real-terms row; never feeds the recommendation. */}
            <TableRow>
              <TableCell className="text-sm text-muted-foreground">
                Giá trị ròng (giá trị thực, đã trừ lạm phát)
              </TableCell>
              <TableCell className="text-right tabular-nums text-sm text-muted-foreground">
                {fmt(realRepay.toFixed())}
              </TableCell>
              <TableCell className="text-right tabular-nums text-sm text-muted-foreground">
                {fmt(realInvest.toFixed())}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        Lạm phát chỉ điều chỉnh giá trị thực hiển thị; không thay đổi khuyến nghị.
      </p>

      {/* Recommendation */}
      <div className="flex items-start gap-3 rounded-xl border border-border bg-muted p-5">
        <Badge
          variant={result.recommendation === "repay" ? "default" : "secondary"}
          className="shrink-0"
        >
          {result.recommendation === "repay" ? "Trả nợ trước hạn" : "Đầu tư"}
        </Badge>
        <p className="text-sm text-muted-foreground">{result.rationale}</p>
      </div>
    </>
  );
}
