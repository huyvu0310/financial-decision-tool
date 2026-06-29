"use client";
import React, { useRef, useState } from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { useDerivedLoan, useHydrated } from "@/store/use-derived";
import {
  exportStateJson,
  parseStateJson,
  scheduleToCsv,
  chartsToCsv,
  downloadCsv,
  downloadJson,
  readFileText,
  ImportError,
} from "@/lib/io";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Download, Upload, RotateCcw, FileJson, FileSpreadsheet } from "lucide-react";

/**
 * Import/Export toolbar placed in the page header.
 * Export JSON: full state snapshot.
 * Export Schedule CSV: optimized schedule rows.
 * Export Charts CSV: chart data series.
 * Import JSON: reads file → validates → importState (errors shown inline).
 * Reset: confirm dialog → resetState().
 */
export function ImportExportBar() {
  const hydrated = useHydrated();
  const state = useLoanStore((s) => ({
    config: s.config,
    extras: s.extras,
    scenarios: s.scenarios,
    activeScenarioId: s.activeScenarioId,
    investmentParams: s.investmentParams,
  }));
  const importState = useLoanStore((s) => s.importState);
  const resetState = useLoanStore((s) => s.resetState);
  const { baseline, optimized } = useDerivedLoan();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);

  function handleExportJson() {
    const json = exportStateJson(state, new Date().toISOString());
    downloadJson("loan-state.json", json);
  }

  function handleExportScheduleCsv() {
    downloadCsv("loan-schedule.csv", scheduleToCsv(optimized));
  }

  function handleExportChartsCsv() {
    downloadCsv("loan-charts.csv", chartsToCsv(baseline, optimized));
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    // Reset input so the same file can be re-imported
    e.target.value = "";
    try {
      const text = await readFileText(file);
      const parsed = parseStateJson(text);
      importState(parsed);
    } catch (err) {
      if (err instanceof ImportError) {
        setImportError(err.message);
      } else {
        setImportError("Failed to read file.");
      }
    }
  }

  function handleReset() {
    resetState();
    setResetDialogOpen(false);
  }

  if (!hydrated) return null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {/* Export JSON */}
        <Button size="sm" variant="outline" onClick={handleExportJson}>
          <FileJson className="h-4 w-4 mr-1" />
          Export JSON
        </Button>

        {/* Export Schedule CSV */}
        <Button size="sm" variant="outline" onClick={handleExportScheduleCsv}>
          <FileSpreadsheet className="h-4 w-4 mr-1" />
          Schedule CSV
        </Button>

        {/* Export Charts CSV */}
        <Button size="sm" variant="outline" onClick={handleExportChartsCsv}>
          <Download className="h-4 w-4 mr-1" />
          Charts CSV
        </Button>

        {/* Import JSON */}
        <Button
          size="sm"
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="h-4 w-4 mr-1" />
          Import JSON
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleImport}
        />

        {/* Reset */}
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive hover:text-destructive"
          onClick={() => setResetDialogOpen(true)}
        >
          <RotateCcw className="h-4 w-4 mr-1" />
          Reset
        </Button>

        {/* Inline import error */}
        {importError && (
          <span className="text-xs text-destructive">
            Import failed: {importError}
          </span>
        )}
      </div>

      {/* Reset confirmation dialog */}
      <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Reset All Data?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground py-2">
            This will restore all loan configuration, repayments, and scenarios
            to their defaults. This action cannot be undone.
          </p>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button variant="destructive" onClick={handleReset}>
              Reset
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
