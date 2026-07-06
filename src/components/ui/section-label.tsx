import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Section label (Minimalist Modern signature): a rounded pill with a small
 * accent dot (optionally pulsing) and uppercase monospace text. Marks the start
 * of each section/tab to create a consistent visual rhythm.
 */
export function SectionLabel({
  children,
  pulse = false,
  className,
}: {
  children: React.ReactNode;
  pulse?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2.5 rounded-full border border-brand/30 bg-brand/5 px-4 py-1.5",
        className,
      )}
    >
      <span
        className={cn("h-2 w-2 rounded-full bg-brand", pulse && "animate-pulse-dot")}
      />
      <span className="font-mono text-[11px] uppercase tracking-[0.15em] text-primary">
        {children}
      </span>
    </div>
  );
}
