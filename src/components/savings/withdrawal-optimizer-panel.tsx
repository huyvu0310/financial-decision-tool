"use client";
import React, { useMemo, useState } from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { useHydrated } from "@/store/use-derived";
import { useDerivedSavings } from "@/store/use-derived-savings";
import { formatCurrency, formatDate } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/**
 * §25 optimizer panel — user selects a §24 cash requirement (defaults to the
 * bound down-payment one) and sees its withdrawal plan. Reuses
 * `useDerivedSavings().requirementsPlan` (already try/catch-guarded, F5)
 * rather than calling the engine directly, so a malformed record can never
 * crash this panel.
 */
export function WithdrawalOptimizerPanel() {
  const hydrated = useHydrated();
  const currency = useLoanStore((s) => s.config.currency);
  const requirements = useLoanStore((s) => s.cashRequirements);
  const accounts = useLoanStore((s) => s.savingsAccounts);
  const downPaymentRequirementId = useLoanStore((s) => s.housePlan.downPaymentRequirementId);
  const { requirementsPlan } = useDerivedSavings();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeId = selectedId ?? downPaymentRequirementId ?? requirements[0]?.id ?? null;

  const accountsById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const planEntry = requirementsPlan?.plans.find((p) => p.requirementId === activeId) ?? null;
  const activeRequirement = requirements.find((r) => r.id === activeId) ?? null;

  if (!hydrated) {
    return <div className="h-40 animate-pulse rounded bg-muted" />;
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="font-bold text-base">Tối ưu rút tiền (§25)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {requirements.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Chưa có nhu cầu tiền mặt nào. Thêm ở mục &quot;Nhu cầu tiền mặt&quot; phía trên.
          </p>
        ) : (
          <>
            <Select value={activeId ?? undefined} onValueChange={setSelectedId}>
              <SelectTrigger><SelectValue placeholder="Chọn nhu cầu tiền mặt" /></SelectTrigger>
              <SelectContent>
                {requirements.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {(r.name ?? r.id)} — {formatCurrency(r.amount, currency)} ({formatDate(r.requiredByDate)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {planEntry && activeRequirement && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Badge variant={planEntry.plan.status === "OK" ? "success" : "destructive"}>
                    {planEntry.plan.status === "OK" ? "Đủ tiền" : "Thiếu tiền"}
                  </Badge>
                  {planEntry.plan.status !== "OK" && (
                    <span className="text-sm text-destructive">
                      Thiếu {formatCurrency(planEntry.plan.shortfall, currency)}
                    </span>
                  )}
                </div>

                {planEntry.plan.lines.length > 0 && (
                  <div className="rounded-xl border border-border bg-muted overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Sổ</TableHead>
                          <TableHead className="text-right">Rút</TableHead>
                          <TableHead className="text-right">Mất lãi</TableHead>
                          <TableHead className="text-right">Phạt</TableHead>
                          <TableHead>Trạng thái</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {planEntry.plan.lines.map((line) => {
                          const account = accountsById.get(line.accountId);
                          return (
                            <TableRow key={line.accountId}>
                              <TableCell className="text-sm">{account?.name ?? line.accountId}</TableCell>
                              <TableCell className="text-right tabular-nums">
                                {formatCurrency(line.withdrawAmount, currency)}
                              </TableCell>
                              <TableCell className="text-right tabular-nums text-destructive">
                                {formatCurrency(line.lostInterest, currency)}
                              </TableCell>
                              <TableCell className="text-right tabular-nums text-destructive">
                                {formatCurrency(line.penalty, currency)}
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-wrap gap-1">
                                  {line.afterMaturity && <Badge variant="secondary">Sau đáo hạn</Badge>}
                                  {line.renewalWarning && (
                                    <Badge variant="warning" title={line.renewalWarning}>Tái tục ước tính</Badge>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}

                {planEntry.plan.excluded.length > 0 && (
                  <div className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning-foreground">
                    {planEntry.plan.excluded.length} sổ bị loại khỏi kế hoạch:{" "}
                    {planEntry.plan.excluded
                      .map((ex) => {
                        const account = accountsById.get(ex.accountId);
                        const reason = ex.reason === "not-yet-deposited" ? "chưa đến ngày gửi" : "hết tiền";
                        return `${account?.name ?? ex.accountId} (${reason})`;
                      })
                      .join(", ")}
                  </div>
                )}

                <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-sm">
                  <span className="text-muted-foreground">Tổng chi phí (mất lãi + phạt)</span>
                  <span className="font-semibold tabular-nums">{formatCurrency(planEntry.plan.totalCost, currency)}</span>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
