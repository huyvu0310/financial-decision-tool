"use client";
import React, { useRef, useState } from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { useDerivedLoan, useHydrated } from "@/store/use-derived";
import { compareScenarios } from "@/lib/loan-engine";
import {
  exportStateJson,
  parseStateJson,
  scheduleToCsv,
  chartsToCsv,
  scenariosToCsv,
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
import { Download, Upload, RotateCcw, FileJson, FileSpreadsheet, ListChecks } from "lucide-react";
import { SavingsCsvExportButtons } from "./savings-csv-export-buttons";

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
    savingsAccounts: s.savingsAccounts,
    cashRequirements: s.cashRequirements,
    housePlan: s.housePlan,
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

  function handleExportScenariosCsv() {
    const { results } = compareScenarios(state.config, state.scenarios);
    downloadCsv("loan-scenarios.csv", scenariosToCsv(results));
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
        setImportError("Không đọc được tệp.");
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
      <div className="flex flex-wrap items-center gap-3">
        {/* Export JSON */}
        <Button size="sm" variant="outline" onClick={handleExportJson}>
          <FileJson className="h-4 w-4 mr-1.5" />
          Xuất JSON
        </Button>

        {/* Export Schedule CSV */}
        <Button size="sm" variant="outline" onClick={handleExportScheduleCsv}>
          <FileSpreadsheet className="h-4 w-4 mr-1.5" />
          CSV lịch trả nợ
        </Button>

        {/* Export Charts CSV */}
        <Button size="sm" variant="outline" onClick={handleExportChartsCsv}>
          <Download className="h-4 w-4 mr-1.5" />
          CSV biểu đồ
        </Button>

        {/* Export Scenarios CSV (§20) */}
        <Button size="sm" variant="outline" onClick={handleExportScenariosCsv}>
          <ListChecks className="h-4 w-4 mr-1.5" />
          CSV kịch bản
        </Button>

        {/* Savings/house-purchase CSV exports (§23–28) — self-contained, each
            button guards on its own derived data (extracted to keep this
            file under the ~200-line guideline). */}
        <SavingsCsvExportButtons />

        {/* Import JSON */}
        <Button
          size="sm"
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="h-4 w-4 mr-1.5" />
          Nhập JSON
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleImport}
        />

        {/* Separator (faint) */}
        <span className="h-5 w-px bg-border" aria-hidden />

        {/* Reset */}
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive hover:text-destructive"
          onClick={() => setResetDialogOpen(true)}
        >
          <RotateCcw className="h-4 w-4 mr-1.5" />
          Đặt lại
        </Button>

        {/* Inline import error */}
        {importError && (
          <span className="text-xs text-destructive font-medium">
            Nhập thất bại: {importError}
          </span>
        )}
      </div>

      {/* Reset confirmation dialog */}
      <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Đặt lại toàn bộ dữ liệu?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground py-2">
            Thao tác này sẽ khôi phục toàn bộ cấu hình khoản vay, các khoản trả
            trước hạn và kịch bản về mặc định. Không thể hoàn tác.
          </p>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Hủy</Button>
            </DialogClose>
            <Button variant="destructive" onClick={handleReset}>
              Đặt lại
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
