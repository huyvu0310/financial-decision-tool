"use client";
import React from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Trash2 } from "lucide-react";
import type { PenaltyType, PenaltyRule } from "@/lib/loan-engine";

/**
 * Penalty config form — penalty type select + editable year-band rules table.
 * Wires to useLoanStore.updatePenalty.
 */
export function PenaltyConfigForm() {
  const penalty = useLoanStore((s) => s.config.penalty);
  const updatePenalty = useLoanStore((s) => s.updatePenalty);

  function addRule() {
    const lastYear = penalty.rules.at(-1)?.toYear;
    const fromYear = lastYear != null ? lastYear + 1 : 1;
    const newRule: PenaltyRule = { fromYear, value: 0 };
    updatePenalty({ rules: [...penalty.rules, newRule] });
  }

  function updateRule(idx: number, patch: Partial<PenaltyRule>) {
    const rules = [...penalty.rules];
    rules[idx] = { ...rules[idx], ...patch };
    updatePenalty({ rules });
  }

  function removeRule(idx: number) {
    updatePenalty({ rules: penalty.rules.filter((_, i) => i !== idx) });
  }

  const valueLabel =
    penalty.type === "fixed-fee" ? "Phí cố định" : "Tỷ lệ (%)";

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="font-bold text-base">Cấu hình phí phạt</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Penalty type inset well */}
        <div className="rounded-xl border border-border bg-muted p-6 space-y-2">
          <Label>Loại phí phạt</Label>
          <Select
            value={penalty.type}
            onValueChange={(v) => updatePenalty({ type: v as PenaltyType })}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="percent-of-extra">% trên số tiền trả thêm</SelectItem>
              <SelectItem value="percent-of-remaining">% trên dư nợ gốc còn lại</SelectItem>
              <SelectItem value="fixed-fee">Phí cố định</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Year-band rules table — inset well */}
        <div className="rounded-xl border border-border bg-muted p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground">Quy tắc phí phạt theo năm</span>
            <Button size="sm" variant="outline" onClick={addRule}>
              <Plus className="h-3 w-3 mr-1" /> Thêm quy tắc
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Từ năm</TableHead>
                <TableHead>Đến năm</TableHead>
                <TableHead>{valueLabel}</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {penalty.rules.map((rule, idx) => (
                <TableRow key={idx}>
                  <TableCell>
                    <Input
                      type="number"
                      min={1}
                      defaultValue={rule.fromYear}
                      onBlur={(e) => {
                        const n = parseInt(e.target.value, 10);
                        if (!isNaN(n) && n >= 1) updateRule(idx, { fromYear: n });
                      }}
                      className="h-8 w-20"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min={1}
                      placeholder="không giới hạn"
                      defaultValue={rule.toYear ?? ""}
                      onBlur={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          updateRule(idx, { toYear: undefined });
                        } else {
                          const n = parseInt(raw, 10);
                          if (!isNaN(n) && n >= 1) updateRule(idx, { toYear: n });
                        }
                      }}
                      className="h-8 w-20"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min={0}
                      step={0.1}
                      defaultValue={rule.value}
                      onBlur={(e) => {
                        const n = parseFloat(e.target.value);
                        if (!isNaN(n) && n >= 0) updateRule(idx, { value: n });
                      }}
                      className="h-8 w-24"
                    />
                  </TableCell>
                  <TableCell>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-destructive"
                      onClick={() => removeRule(idx)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
