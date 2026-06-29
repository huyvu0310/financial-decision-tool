"use client";
import React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LoanConfigForm } from "@/components/config/loan-config-form";
import { InterestConfigForm } from "@/components/config/interest-config-form";
import { PenaltyConfigForm } from "@/components/config/penalty-config-form";
import { SummaryCardsHydrated } from "@/components/dashboard/summary-cards";
import { ScheduleTable } from "@/components/schedule/schedule-table";
import { RemainingPrincipalChart } from "@/components/charts/remaining-principal-chart";
import { InterestYearlyChart } from "@/components/charts/interest-yearly-chart";
import { CashFlowMonthlyChart } from "@/components/charts/cash-flow-monthly-chart";
import { InterestVsPrincipalChart } from "@/components/charts/interest-vs-principal-chart";
import { EarlyRepaymentManager } from "@/components/repayments/early-repayment-manager";
import { ScenarioManager } from "@/components/scenarios/scenario-manager";
import { ScenarioComparisonTable } from "@/components/scenarios/scenario-comparison-table";
import { WhatIfPanel } from "@/components/analysis/what-if-panel";
import { BreakEvenView } from "@/components/analysis/break-even-view";
import { RecommendationCard } from "@/components/analysis/recommendation-card";
import { InvestmentComparison } from "@/components/analysis/investment-comparison";
import { ImportExportBar } from "@/components/io/import-export-bar";

/**
 * Main single-page app — tabbed layout using shadcn Tabs.
 * All sections are client components; hydration guard is inside SummaryCardsHydrated.
 */
export default function HomePage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="container py-4 space-y-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              Loan Optimization &amp; Financial Decision Planner
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Simulate home loans, compare strategies, and optimise early repayments.
            </p>
          </div>
          <ImportExportBar />
        </div>
      </header>

      <main className="container py-6">
        <Tabs defaultValue="dashboard" className="space-y-6">
          <TabsList className="flex-wrap h-auto gap-1">
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="config">Config</TabsTrigger>
            <TabsTrigger value="repayments">Repayments</TabsTrigger>
            <TabsTrigger value="schedule">Schedule</TabsTrigger>
            <TabsTrigger value="charts">Charts</TabsTrigger>
            <TabsTrigger value="scenarios">Scenarios</TabsTrigger>
            <TabsTrigger value="analysis">Analysis</TabsTrigger>
          </TabsList>

          {/* Dashboard tab */}
          <TabsContent value="dashboard" className="space-y-6">
            <SummaryCardsHydrated />
          </TabsContent>

          {/* Config tab */}
          <TabsContent value="config" className="space-y-4">
            <LoanConfigForm />
            <InterestConfigForm />
            <PenaltyConfigForm />
          </TabsContent>

          {/* Repayments tab */}
          <TabsContent value="repayments" className="space-y-4">
            <EarlyRepaymentManager />
          </TabsContent>

          {/* Schedule tab */}
          <TabsContent value="schedule">
            <ScheduleTable />
          </TabsContent>

          {/* Charts tab */}
          <TabsContent value="charts" className="space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <RemainingPrincipalChart />
              <InterestYearlyChart />
              <CashFlowMonthlyChart />
              <InterestVsPrincipalChart />
            </div>
          </TabsContent>

          {/* Scenarios tab */}
          <TabsContent value="scenarios" className="space-y-4">
            <ScenarioManager />
            <ScenarioComparisonTable />
          </TabsContent>

          {/* Analysis tab */}
          <TabsContent value="analysis" className="space-y-4">
            <WhatIfPanel />
            <BreakEvenView />
            <RecommendationCard />
            <InvestmentComparison />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
