"use client";
import React from "react";
import { useDerivedLoan, useHydrated } from "@/store/use-derived";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle } from "lucide-react";

/**
 * Recommendation card — reads useDerivedLoan().recommendation.
 * Color-coded: green border + badge when recommended, amber/destructive when not.
 */
export function RecommendationCard() {
  const hydrated = useHydrated();
  const { recommendation } = useDerivedLoan();

  if (!hydrated) {
    return <div className="h-32 animate-pulse rounded bg-muted" />;
  }

  const { recommended, headline, reasons } = recommendation;

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center gap-3">
          {/* Gradient icon badge — recommended: brand gradient; not recommended: warning */}
          <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white ${recommended ? "bg-gradient-to-br from-brand to-brand-light" : "bg-warning"}`}>
            {recommended ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <XCircle className="h-5 w-5" />
            )}
          </div>
          <CardTitle className="font-bold text-base">Khuyến nghị</CardTitle>
          <Badge
            variant={recommended ? "success" : "warning"}
            className="ml-auto"
          >
            {recommended ? "Nên thực hiện" : "Không nên"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm font-medium">{headline}</p>
        <ul className="space-y-2">
          {reasons.map((r, i) => (
            <li
              key={i}
              className="flex gap-3 rounded-lg border border-border bg-muted px-4 py-2"
            >
              <span className={`text-sm shrink-0 ${recommended ? "text-success" : "text-warning"}`}>•</span>
              <span className="text-sm text-muted-foreground">{r}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
