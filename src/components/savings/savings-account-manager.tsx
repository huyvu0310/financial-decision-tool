"use client";
import React, { useState } from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { useHydrated } from "@/store/use-derived";
import { formatCurrency, formatPercent, formatDate } from "@/lib/loan-engine";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SavingsAccountForm } from "./savings-account-form";
import { RULE_KIND_LABELS } from "./savings-labels";
import type { SavingsAccount } from "@/lib/savings-engine";

/**
 * §23 term-deposit portfolio CRUD — list with Add / Edit / Delete via
 * shadcn Dialog, mirroring EarlyRepaymentManager's pattern.
 */
export function SavingsAccountManager() {
  const hydrated = useHydrated();
  const accounts = useLoanStore((s) => s.savingsAccounts);
  const currency = useLoanStore((s) => s.config.currency);
  const addAccount = useLoanStore((s) => s.addSavingsAccount);
  const editAccount = useLoanStore((s) => s.editSavingsAccount);
  const removeAccount = useLoanStore((s) => s.removeSavingsAccount);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SavingsAccount | null>(null);

  if (!hydrated) {
    return <div className="h-32 animate-pulse rounded bg-muted" />;
  }

  function openAdd() {
    setEditing(null);
    setOpen(true);
  }

  function openEdit(account: SavingsAccount) {
    setEditing(account);
    setOpen(true);
  }

  function handleSubmit(data: Omit<SavingsAccount, "id">) {
    if (editing) {
      editAccount(editing.id, data);
    } else {
      addAccount(data);
    }
    setOpen(false);
  }

  const sorted = [...accounts].sort((a, b) => a.maturityDate.localeCompare(b.maturityDate));

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="font-bold text-base">Sổ tiết kiệm (§23)</CardTitle>
          <Button size="sm" onClick={openAdd}>
            <Plus className="h-4 w-4 mr-1" /> Thêm sổ
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {sorted.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Chưa có sổ tiết kiệm nào. Thêm sổ ở trên.
          </p>
        ) : (
          <div className="rounded-xl border border-border bg-muted overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Sổ</TableHead>
                  <TableHead className="text-right">Gốc</TableHead>
                  <TableHead className="text-right">Lãi suất</TableHead>
                  <TableHead>Đáo hạn</TableHead>
                  <TableHead>Quy tắc rút sớm</TableHead>
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((account) => (
                  <TableRow key={account.id}>
                    <TableCell>
                      <p className="text-sm font-medium">{account.name ?? account.id}</p>
                      {account.bank && <p className="text-xs text-muted-foreground">{account.bank}</p>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(account.principal, currency)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatPercent(account.interestRate)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {formatDate(account.maturityDate)}
                      {account.autoRenew && (
                        <Badge variant="secondary" className="ml-2">Tự tái tục</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {RULE_KIND_LABELS[account.earlyWithdrawalRule.kind]}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(account)}>
                          <Pencil className="h-3 w-3" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive"
                          onClick={() => removeAccount(account.id)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Sửa sổ tiết kiệm" : "Thêm sổ tiết kiệm"}</DialogTitle>
          </DialogHeader>
          <SavingsAccountForm initial={editing} onSubmit={handleSubmit} onCancel={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </Card>
  );
}
