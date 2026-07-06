"use client";
import React, { useState } from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { useDerivedHousePlan } from "@/store/use-derived-house-plan";
import { formatCurrency, formatDate } from "@/lib/loan-engine";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 12;

/** Paginated §28 cash-flow table — reads only from `useDerivedHousePlan` (no math here). */
export function HousePlanCashflowTable() {
  const currency = useLoanStore((s) => s.config.currency);
  const { plan } = useDerivedHousePlan();
  const [page, setPage] = useState(0);

  if (!plan || plan.cashFlow.length === 0) return null;

  const rows = plan.cashFlow;
  const totalPages = Math.ceil(rows.length / PAGE_SIZE);
  const pageRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const fmt = (v: string) => formatCurrency(v, currency);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Dòng tiền theo tháng (§28)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="overflow-x-auto rounded-xl border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">Tháng</TableHead>
                <TableHead>Ngày</TableHead>
                <TableHead className="text-right">Đầu kỳ</TableHead>
                <TableHead className="text-right">Lương</TableHead>
                <TableHead className="text-right">Thưởng</TableHead>
                <TableHead className="text-right">Tiền rút sổ</TableHead>
                <TableHead className="text-right">Sổ đáo hạn</TableHead>
                <TableHead className="text-right">Trả trước nhà</TableHead>
                <TableHead className="text-right">Trả góp vay</TableHead>
                <TableHead className="text-right">Chi phí sinh hoạt</TableHead>
                <TableHead className="text-right">Cuối kỳ</TableHead>
                <TableHead className="text-right">Tài sản ròng</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((row) => (
                <TableRow key={row.month} className={cn(row.isDeficit && "bg-destructive/10")}>
                  <TableCell className="text-muted-foreground">{row.month}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatDate(row.date)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmt(row.opening)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmt(row.salary)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmt(row.bonus)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmt(row.withdrawalProceeds)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmt(row.depositMaturities)}</TableCell>
                  <TableCell className="text-right tabular-nums text-destructive">{fmt(row.downPayment)}</TableCell>
                  <TableCell className="text-right tabular-nums text-destructive">{fmt(row.loanPayment)}</TableCell>
                  <TableCell className="text-right tabular-nums text-destructive">{fmt(row.livingExpenses)}</TableCell>
                  <TableCell className={cn("text-right tabular-nums font-medium", row.isDeficit && "text-destructive")}>
                    {fmt(row.closing)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums font-medium text-success">{fmt(row.netWorth)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Hiển thị dòng {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, rows.length)} / {rows.length}
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="icon"
              variant="ghost"
              className="h-11 w-11 rounded-xl"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="tabular-nums">{page + 1} / {totalPages}</span>
            <Button
              size="icon"
              variant="ghost"
              className="h-11 w-11 rounded-xl"
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
