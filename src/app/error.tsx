"use client";
import React, { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";

/**
 * Next.js App Router error boundary (F4 Critical).
 *
 * `parseDate` now THROWS on invalid ISO input by design (engine determinism).
 * The import validators and rehydrate coerce-or-drop layer should catch bad
 * dates before they ever reach the engine, but this boundary is the last line
 * of defense: it turns any uncaught render-time crash into a recoverable,
 * user-visible screen instead of a blank white page / crash loop, and offers
 * a one-click reset of the persisted state (LocalStorage key `fdp-state-v1`).
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // eslint-disable-next-line no-console
    console.error("Unhandled application error:", error);
  }, [error]);

  function handleResetState() {
    try {
      window.localStorage.removeItem("fdp-state-v1");
    } catch {
      // LocalStorage unavailable (private mode, etc.) — reload still helps.
    }
    window.location.reload();
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-8 text-center">
      <div className="grid h-16 w-16 place-items-center rounded-full bg-destructive/10 text-destructive">
        <AlertTriangle className="h-8 w-8" />
      </div>
      <div className="max-w-md space-y-2">
        <h1 className="font-display text-2xl text-foreground">Đã xảy ra lỗi</h1>
        <p className="text-sm text-muted-foreground">
          Ứng dụng gặp sự cố không mong muốn — có thể do dữ liệu đã lưu bị hỏng.
          Bạn có thể thử lại hoặc đặt lại toàn bộ dữ liệu đã lưu trên trình duyệt này.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button variant="outline" onClick={() => reset()}>
          Thử lại
        </Button>
        <Button variant="destructive" onClick={handleResetState}>
          Đặt lại dữ liệu ứng dụng
        </Button>
      </div>
    </div>
  );
}
