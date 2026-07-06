"use client";
import React, { useState } from "react";
import { useDerivedLoan } from "@/store/use-derived";
import { useLoanStore } from "@/store/use-loan-store";
import { formatCurrency, formatDate, formatPercent } from "@/lib/loan-engine";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ScheduleRow } from "@/lib/loan-engine";

const PAGE_SIZE = 24;

/** Row background based on flags: rateChange=warning, extraPayment=success, completed=muted. */
function rowClass(row: ScheduleRow): string {
  if (row.flags?.completed) return "bg-foreground/[0.04]";
  if (row.flags?.extraPayment) return "bg-success/15";
  if (row.flags?.rateChange) return "bg-warning/15";
  return "";
}

/**
 * Paginated schedule table — all ScheduleRow columns, row highlighting via flags.
 * Uses optimized schedule from useDerivedLoan.
 */
export function ScheduleTable() {
  const currency = useLoanStore((s) => s.config.currency);
  const { optimized } = useDerivedLoan();
  const [page, setPage] = useState(0);

  const rows = optimized.rows;
  const totalPages = Math.ceil(rows.length / PAGE_SIZE);
  const pageRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const fmt = (v: string) => formatCurrency(v, currency);

  return (
    <div className="space-y-3">
      {/* Legend */}
      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded-sm bg-warning/50" /> Đổi lãi suất</span>
        <span className="flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded-sm bg-success/50" /> Trả thêm</span>
        <span className="flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded-sm bg-foreground/10" /> Đã thanh toán</span>
      </div>

      {/* Table — inset well */}
      <div className="overflow-x-auto rounded-xl border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">Tháng</TableHead>
              <TableHead>Ngày thanh toán</TableHead>
              <TableHead className="text-right">Dư nợ đầu kỳ</TableHead>
              <TableHead className="text-right">Lãi suất</TableHead>
              <TableHead className="text-right">Lãi</TableHead>
              <TableHead className="text-right">Gốc</TableHead>
              <TableHead className="text-right">Khoản trả theo lịch</TableHead>
              <TableHead className="text-right">Trả thêm</TableHead>
              <TableHead className="text-right">Phí phạt</TableHead>
              <TableHead className="text-right">Dư nợ cuối kỳ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageRows.map((row) => (
              <TableRow key={row.month} className={cn(rowClass(row))}>
                <TableCell className="text-muted-foreground">{row.month}</TableCell>
                <TableCell className="whitespace-nowrap">{formatDate(row.paymentDate)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmt(row.beginningPrincipal)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPercent(row.interestRate)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmt(row.interest)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmt(row.principal)}</TableCell>
                <TableCell className="text-right tabular-nums">{fmt(row.scheduledPayment)}</TableCell>
                <TableCell className="text-right tabular-nums text-success">
                  {row.flags?.extraPayment ? fmt(row.extraPayment) : "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums text-destructive">
                  {row.flags?.extraPayment ? fmt(row.penalty) : "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums">{fmt(row.endingPrincipal)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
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
    </div>
  );
}
