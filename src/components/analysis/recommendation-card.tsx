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
    <Card
      className={
        recommended
          ? "border-green-500/50 bg-green-500/5"
          : "border-amber-500/50 bg-amber-500/5"
      }
    >
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          {recommended ? (
            <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400 shrink-0" />
          ) : (
            <XCircle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
          )}
          <CardTitle className="text-base">Recommendation</CardTitle>
          <Badge
            variant={recommended ? "default" : "destructive"}
            className={
              recommended
                ? "bg-green-600 hover:bg-green-600 ml-auto"
                : "ml-auto"
            }
          >
            {recommended ? "Recommended" : "Not Recommended"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm font-medium">{headline}</p>
        <ul className="space-y-1">
          {reasons.map((r, i) => (
            <li key={i} className="text-sm text-muted-foreground flex gap-2">
              <span className="text-muted-foreground/50">•</span>
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
