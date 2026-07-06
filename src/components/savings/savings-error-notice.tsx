"use client";
import React from "react";
import { useDerivedSavings } from "@/store/use-derived-savings";
import { useHydrated } from "@/store/use-derived";
import { AlertTriangle } from "lucide-react";

/**
 * Renders `useDerivedSavings().error` (F5 Critical) — a fixable banner
 * naming the offending record instead of letting the Savings tab crash.
 * Persistent (no dismiss): it reflects the CURRENT store state, so it
 * disappears on its own once the named record is fixed/removed.
 */
export function SavingsErrorNotice() {
  const hydrated = useHydrated();
  const { error } = useDerivedSavings();

  if (!hydrated || !error) return null;

  return (
    <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-medium">Không thể tính toán một phần dữ liệu tiết kiệm</p>
        <p className="text-destructive/90">{error.message}</p>
        {error.recordId && (
          <p className="mt-1 text-xs text-destructive/80">
            Vui lòng sửa hoặc xóa bản ghi có id: {error.recordId}
          </p>
        )}
      </div>
    </div>
  );
}
