"use client";
import React, { useState } from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { useHydrated } from "@/store/use-derived";
import { formatCurrency, formatDate } from "@/lib/loan-engine";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Pencil, Trash2, Home } from "lucide-react";
import { CashRequirementForm } from "./cash-requirement-form";
import type { CashRequirement } from "@/lib/savings-engine";

/**
 * §24 cash-requirement CRUD. Each requirement can be designated the
 * "down-payment requirement" — the explicit binding §25–27 plan against
 * (F9 — never a transient selection).
 */
export function CashRequirementManager() {
  const hydrated = useHydrated();
  const requirements = useLoanStore((s) => s.cashRequirements);
  const currency = useLoanStore((s) => s.config.currency);
  const downPaymentRequirementId = useLoanStore((s) => s.housePlan.downPaymentRequirementId);
  const addRequirement = useLoanStore((s) => s.addCashRequirement);
  const editRequirement = useLoanStore((s) => s.editCashRequirement);
  const removeRequirement = useLoanStore((s) => s.removeCashRequirement);
  const setHousePlan = useLoanStore((s) => s.setHousePlan);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CashRequirement | null>(null);

  if (!hydrated) {
    return <div className="h-32 animate-pulse rounded bg-muted" />;
  }

  function openAdd() {
    setEditing(null);
    setOpen(true);
  }

  function openEdit(req: CashRequirement) {
    setEditing(req);
    setOpen(true);
  }

  function handleSubmit(data: Omit<CashRequirement, "id">) {
    if (editing) {
      editRequirement(editing.id, data);
    } else {
      addRequirement(data);
    }
    setOpen(false);
  }

  const sorted = [...requirements].sort((a, b) => a.requiredByDate.localeCompare(b.requiredByDate));

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="font-bold text-base">Nhu cầu tiền mặt (§24)</CardTitle>
          <Button size="sm" onClick={openAdd}>
            <Plus className="h-4 w-4 mr-1" /> Thêm nhu cầu
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {sorted.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Chưa có nhu cầu tiền mặt nào. Thêm ở trên.
          </p>
        ) : (
          <div className="rounded-xl border border-border bg-muted overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mục đích</TableHead>
                  <TableHead className="text-right">Số tiền</TableHead>
                  <TableHead>Ngày cần</TableHead>
                  <TableHead className="w-40" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((req) => {
                  const isDownPayment = req.id === downPaymentRequirementId;
                  return (
                    <TableRow key={req.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">{req.name ?? req.id}</span>
                          {isDownPayment && (
                            <Badge variant="success">
                              <Home className="h-3 w-3 mr-1" /> Trả trước nhà
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCurrency(req.amount, currency)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">{formatDate(req.requiredByDate)}</TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          {!isDownPayment && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              onClick={() => setHousePlan({ downPaymentRequirementId: req.id })}
                            >
                              Đặt làm trả trước nhà
                            </Button>
                          )}
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(req)}>
                            <Pencil className="h-3 w-3" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive"
                            onClick={() => removeRequirement(req.id)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Sửa nhu cầu tiền mặt" : "Thêm nhu cầu tiền mặt"}</DialogTitle>
          </DialogHeader>
          <CashRequirementForm initial={editing} onSubmit={handleSubmit} onCancel={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </Card>
  );
}
