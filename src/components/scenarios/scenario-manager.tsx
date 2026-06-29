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
import type { Scenario, Strategy } from "@/lib/loan-engine";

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
      setNameError("Name is required");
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
            <CardTitle className="text-base">Scenarios</CardTitle>
            <Button size="sm" onClick={openAdd}>
              <Plus className="h-4 w-4 mr-1" /> Add Scenario
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {scenarios.map((sc) => (
            <div
              key={sc.id}
              className="flex items-center justify-between rounded border px-3 py-2"
            >
              <div>
                <p className="text-sm font-medium">{sc.name}</p>
                <p className="text-xs text-muted-foreground capitalize">
                  {sc.strategy.type.replace(/-/g, " ")}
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
            <DialogTitle>{editing ? "Edit Scenario" : "New Scenario"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <Label htmlFor="scenario-name">Scenario Name</Label>
              <Input
                id="scenario-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Repay 50M/year"
              />
              {nameError && <p className="text-xs text-destructive">{nameError}</p>}
            </div>
            <StrategyEditor value={strategy} onChange={setStrategy} />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button onClick={handleSave}>{editing ? "Save" : "Add"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
