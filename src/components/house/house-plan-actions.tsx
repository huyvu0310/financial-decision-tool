"use client";
import React from "react";
import { useDerivedHousePlan } from "@/store/use-derived-house-plan";
import { formatDate } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CalendarClock } from "lucide-react";

/** Dated recommended-actions list — purely a render of `plan.actions` (never
 * fabricates advice; the engine only emits an action when it actually wired
 * the corresponding behavior, e.g. a bonus prepayment — F15b). */
export function HousePlanActions() {
  const { plan } = useDerivedHousePlan();

  if (!plan) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Hành động khuyến nghị</CardTitle>
      </CardHeader>
      <CardContent>
        {plan.actions.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Chưa có hành động nào được đề xuất cho kế hoạch hiện tại.
          </p>
        ) : (
          <ul className="space-y-2">
            {plan.actions.map((action, i) => (
              <li
                key={`${action.date}-${i}`}
                className="flex items-start gap-3 rounded-lg border border-border bg-muted px-4 py-2"
              >
                <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="flex-1">
                  <Badge variant="outline" className="mb-1">{formatDate(action.date)}</Badge>
                  <p className="text-sm text-foreground">{action.action}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {!plan.feasible && (
          <p className="mt-3 text-sm text-destructive">
            Kế hoạch hiện có {plan.deficitMonths.length} tháng thiếu hụt tiền mặt so với quỹ dự phòng.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
