"use client";
import React from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { AlertTriangle, X } from "lucide-react";

/**
 * Surfaces `hydrationNotice` (F4) — set when rehydrate/migrate had to coerce
 * or drop a malformed persisted date. One-time, dismissible; disappears on
 * its own once cleared so it never nags the user on every load.
 */
export function HydrationNoticeBanner() {
  const hasHydrated = useLoanStore((s) => s.hasHydrated);
  const notice = useLoanStore((s) => s.hydrationNotice);
  const clear = useLoanStore((s) => s.setHydrationNotice);

  if (!hasHydrated || !notice) return null;

  return (
    <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning-foreground">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
      <p className="flex-1">{notice}</p>
      <button
        type="button"
        aria-label="Đóng thông báo"
        onClick={() => clear(null)}
        className="shrink-0 text-warning hover:opacity-70"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
