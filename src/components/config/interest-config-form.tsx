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
import type { InterestType, RateChange } from "@/lib/loan-engine";

/**
 * Interest config form — fixed rate, or fixed-then-floating with timeline table.
 * Wires to useLoanStore.updateInterest.
 */
export function InterestConfigForm() {
  const interest = useLoanStore((s) => s.config.interest);
  const updateInterest = useLoanStore((s) => s.updateInterest);

  function setRate(raw: string) {
    const n = parseFloat(raw);
    if (!isNaN(n) && n >= 0) updateInterest({ fixedRate: n });
  }

  function setFixedMonths(raw: string) {
    const n = parseInt(raw, 10);
    if (!isNaN(n) && n > 0) updateInterest({ fixedMonths: n });
  }

  function setMargin(raw: string) {
    const n = parseFloat(raw);
    if (!isNaN(n) && n >= 0) updateInterest({ margin: n });
  }

  function addTimelineRow() {
    const existing = interest.baseRateTimeline ?? [];
    const newRow: RateChange = { effectiveDate: new Date().toISOString().slice(0, 10), baseRate: 5 };
    updateInterest({ baseRateTimeline: [...existing, newRow] });
  }

  function updateTimelineRow(idx: number, patch: Partial<RateChange>) {
    const rows = [...(interest.baseRateTimeline ?? [])];
    rows[idx] = { ...rows[idx], ...patch };
    updateInterest({ baseRateTimeline: rows });
  }

  function removeTimelineRow(idx: number) {
    const rows = (interest.baseRateTimeline ?? []).filter((_, i) => i !== idx);
    updateInterest({ baseRateTimeline: rows });
  }

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="font-bold text-base">Cấu hình lãi suất</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Main fields inset well */}
        <div className="rounded-xl border border-border bg-muted p-6 space-y-6">
          {/* Interest Type */}
          <div className="space-y-2">
            <Label>Loại lãi suất</Label>
            <Select
              value={interest.type}
              onValueChange={(v) => updateInterest({ type: v as InterestType })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="fixed">Cố định</SelectItem>
                <SelectItem value="fixed-then-floating">Cố định rồi thả nổi</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Fixed Rate (always shown) */}
          <div className="space-y-2">
            <Label htmlFor="fixed-rate">
              {interest.type === "fixed" ? "Lãi suất cố định (% năm)" : "Lãi suất cố định (% năm)"}
            </Label>
            <Input
              id="fixed-rate"
              type="number"
              min={0}
              step={0.1}
              defaultValue={interest.fixedRate}
              onBlur={(e) => setRate(e.target.value)}
            />
          </div>
        </div>

        {/* Floating section */}
        {interest.type === "fixed-then-floating" && (
          <>
            {/* Fixed months + margin inset well */}
            <div className="rounded-xl border border-border bg-muted p-6 grid grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="fixed-months">Số tháng cố định</Label>
                <Input
                  id="fixed-months"
                  type="number"
                  min={1}
                  defaultValue={interest.fixedMonths ?? 24}
                  onBlur={(e) => setFixedMonths(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="margin">Biên độ trên lãi suất cơ sở (%)</Label>
                <Input
                  id="margin"
                  type="number"
                  min={0}
                  step={0.1}
                  defaultValue={interest.margin ?? 3.5}
                  onBlur={(e) => setMargin(e.target.value)}
                />
              </div>
            </div>

            {/* Base rate timeline inset well */}
            <div className="rounded-xl border border-border bg-muted p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground">Lịch lãi suất cơ sở</span>
                <Button size="sm" variant="outline" onClick={addTimelineRow}>
                  <Plus className="h-3 w-3 mr-1" /> Thêm dòng
                </Button>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ngày hiệu lực</TableHead>
                    <TableHead>Lãi suất cơ sở (% năm)</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(interest.baseRateTimeline ?? []).map((row, idx) => (
                    <TableRow key={idx}>
                      <TableCell>
                        <Input
                          type="date"
                          defaultValue={row.effectiveDate}
                          onBlur={(e) => updateTimelineRow(idx, { effectiveDate: e.target.value })}
                          className="h-8"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          min={0}
                          step={0.1}
                          defaultValue={row.baseRate}
                          onBlur={(e) => {
                            const n = parseFloat(e.target.value);
                            if (!isNaN(n) && n >= 0) updateTimelineRow(idx, { baseRate: n });
                          }}
                          className="h-8"
                        />
                      </TableCell>
                      <TableCell>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-destructive"
                          onClick={() => removeTimelineRow(idx)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
