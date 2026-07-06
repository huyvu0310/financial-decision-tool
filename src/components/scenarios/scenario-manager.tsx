"use client";
import React, { useState } from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { useHydrated } from "@/store/use-derived";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { StrategyEditor } from "./strategy-editor";
import type { Scenario, Strategy, StrategyType } from "@/lib/loan-engine";

/** Vietnamese display labels for each strategy type. */
const STRATEGY_LABELS: Record<StrategyType, string> = {
  none: "Không trả trước",
  "fixed-monthly": "Cố định hàng tháng",
  "fixed-annual": "Cố định hàng năm",
  bonus: "Tiền thưởng",
  threshold: "Theo ngưỡng tiết kiệm",
  "lump-after-years": "Trả một lần sau N năm",
};

/**
 * Scenario CRUD panel. Scenarios are persisted in the store; the baseline
 * "No repayment" scenario (id="baseline") cannot be deleted.
 */
export function ScenarioManager() {
  const hydrated = useHydrated();
  const scenarios = useLoanStore((s) => s.scenarios);
  const addScenario = useLoanStore((s) => s.addScenario);
  const updateScenario = useLoanStore((s) => s.updateScenario);
  const removeScenario = useLoanStore((s) => s.removeScenario);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Scenario | null>(null);
  const [name, setName] = useState("");
  const [strategy, setStrategy] = useState<Strategy>({ type: "none" });
  const [nameError, setNameError] = useState("");

  function openAdd() {
    setEditing(null);
    setName("");
    setStrategy({ type: "none" });
    setNameError("");
    setDialogOpen(true);
  }

  function openEdit(sc: Scenario) {
    setEditing(sc);
    setName(sc.name);
    setStrategy(sc.strategy);
    setNameError("");
    setDialogOpen(true);
  }

  function handleSave() {
    if (!name.trim()) {
      setNameError("Tên là bắt buộc");
      return;
    }
    if (editing) {
      updateScenario(editing.id, { name: name.trim(), strategy });
    } else {
      addScenario({ name: name.trim(), strategy });
    }
    setDialogOpen(false);
  }

  if (!hydrated) {
    return <div className="h-24 animate-pulse rounded bg-muted" />;
  }

  return (
    <>
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="font-bold text-base">Kịch bản</CardTitle>
            <Button size="sm" onClick={openAdd}>
              <Plus className="h-4 w-4 mr-1" /> Thêm kịch bản
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {scenarios.map((sc) => (
            <div
              key={sc.id}
              className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3"
            >
              <div>
                <p className="text-sm font-medium">{sc.name}</p>
                <p className="text-xs text-muted-foreground">
                  {STRATEGY_LABELS[sc.strategy.type]}
                </p>
              </div>
              <div className="flex gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  onClick={() => openEdit(sc)}
                >
                  <Pencil className="h-3 w-3" />
                </Button>
                {sc.id !== "baseline" && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-destructive"
                    onClick={() => removeScenario(sc.id)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Sửa kịch bản" : "Kịch bản mới"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <Label htmlFor="scenario-name">Tên kịch bản</Label>
              <Input
                id="scenario-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ví dụ: Trả 50M/năm"
              />
              {nameError && <p className="text-xs text-destructive">{nameError}</p>}
            </div>
            <StrategyEditor value={strategy} onChange={setStrategy} />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Hủy</Button>
            </DialogClose>
            <Button onClick={handleSave}>{editing ? "Lưu" : "Thêm"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
