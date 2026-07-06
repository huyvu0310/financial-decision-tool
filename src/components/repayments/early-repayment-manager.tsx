"use client";
import React, { useState } from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { formatCurrency, formatDate, sanitizeMoneyInput } from "@/lib/loan-engine";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Pencil, Trash2 } from "lucide-react";
import type { EarlyRepayment } from "@/lib/loan-engine";

interface FormState {
  date: string;
  amount: string;
  note: string;
}

const EMPTY_FORM: FormState = { date: new Date().toISOString().slice(0, 10), amount: "", note: "" };

function validateForm(f: FormState): string | null {
  if (!f.date) return "Ngày là bắt buộc";
  const clean = sanitizeMoneyInput(f.amount);
  if (clean === null || parseFloat(clean) <= 0) return "Số tiền phải là số dương";
  return null;
}

/**
 * Early repayment CRUD — list with Add / Edit / Delete via shadcn Dialog.
 * Multiple repayments per month are allowed; changes recompute store live.
 */
export function EarlyRepaymentManager() {
  const extras = useLoanStore((s) => s.extras);
  const currency = useLoanStore((s) => s.config.currency);
  const addExtra = useLoanStore((s) => s.addExtra);
  const editExtra = useLoanStore((s) => s.editExtra);
  const removeExtra = useLoanStore((s) => s.removeExtra);

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);

  function openAdd() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setOpen(true);
  }

  function openEdit(extra: EarlyRepayment) {
    setEditingId(extra.id);
    setForm({ date: extra.date, amount: extra.amount, note: extra.note ?? "" });
    setError(null);
    setOpen(true);
  }

  function handleSave() {
    const err = validateForm(form);
    if (err) { setError(err); return; }

    const amount = sanitizeMoneyInput(form.amount) ?? "0";
    if (editingId) {
      editExtra(editingId, { date: form.date, amount, note: form.note || undefined });
    } else {
      addExtra({ date: form.date, amount, note: form.note || undefined });
    }
    setOpen(false);
  }

  function handleDelete(id: string) {
    removeExtra(id);
  }

  const sorted = [...extras].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-4">
      {/* Header row */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {extras.length} khoản trả trước hạn đã lên lịch
        </p>
        <Button size="sm" onClick={openAdd}>
          <Plus className="h-4 w-4 mr-1" /> Thêm khoản trả
        </Button>
      </div>

      {/* Repayment list — inset well */}
      {sorted.length > 0 && (
        <div className="rounded-xl border border-border bg-muted overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ngày</TableHead>
                <TableHead className="text-right">Số tiền</TableHead>
                <TableHead>Ghi chú</TableHead>
                <TableHead className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((extra) => (
                <TableRow key={extra.id}>
                  <TableCell className="whitespace-nowrap">{formatDate(extra.date)}</TableCell>
                  <TableCell className="text-right tabular-nums text-success font-medium">
                    {formatCurrency(extra.amount, currency)}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">{extra.note ?? "—"}</TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(extra)}>
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive"
                        onClick={() => handleDelete(extra.id)}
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? "Sửa khoản trả" : "Thêm khoản trả trước hạn"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="er-date">Ngày</Label>
              <Input
                id="er-date"
                type="date"
                value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="er-amount">Số tiền ({currency})</Label>
              <Input
                id="er-amount"
                placeholder="e.g. 50000000"
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="er-note">Ghi chú (tùy chọn)</Label>
              <Input
                id="er-note"
                placeholder="Ví dụ: Thưởng hàng năm"
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Hủy</Button>
            <Button onClick={handleSave}>{editingId ? "Lưu thay đổi" : "Thêm"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
