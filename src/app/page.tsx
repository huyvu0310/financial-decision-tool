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
import { AdvancedMetricsCard } from "@/components/analysis/advanced-metrics-card";
import { ImportExportBar } from "@/components/io/import-export-bar";
import { HydrationNoticeBanner } from "@/components/io/hydration-notice-banner";
import { SectionLabel } from "@/components/ui/section-label";
import { SavingsPortfolioSummary } from "@/components/savings/savings-portfolio-summary";
import { SavingsAccountManager } from "@/components/savings/savings-account-manager";
import { CashRequirementManager } from "@/components/savings/cash-requirement-manager";
import { WithdrawalOptimizerPanel } from "@/components/savings/withdrawal-optimizer-panel";
import { StrategyComparisonTable } from "@/components/savings/strategy-comparison-table";
import { FinancialImpactPanel } from "@/components/savings/financial-impact-panel";
import { SavingsErrorNotice } from "@/components/savings/savings-error-notice";
import { HousePurchasePlanner } from "@/components/house/house-purchase-planner";

/**
 * Main single-page app — tabbed layout using shadcn Tabs.
 * All sections are client components; hydration guard is inside SummaryCardsHydrated.
 */
export default function HomePage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-7xl px-4 py-8 md:px-8 md:py-12">
        <div className="mb-6 empty:mb-0">
          <HydrationNoticeBanner />
        </div>

        {/* Header */}
        <header className="mb-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <SectionLabel pulse>Hỗ trợ quyết định tài chính</SectionLabel>
            <h1 className="mt-4 font-display text-3xl leading-[1.05] tracking-tight text-foreground md:text-5xl">
              Tối ưu <span className="gradient-text">Khoản vay</span>
            </h1>
            <p className="mt-3 max-w-xl text-base text-muted-foreground">
              Mô phỏng khoản vay, so sánh chiến lược và quyết định trả nợ trước hạn hay đầu tư.
            </p>
          </div>
          <ImportExportBar />
        </header>

        <Tabs defaultValue="dashboard" className="space-y-8">
          <TabsList className="flex h-auto flex-wrap gap-1.5">
            <TabsTrigger value="dashboard">Tổng quan</TabsTrigger>
            <TabsTrigger value="config">Cấu hình</TabsTrigger>
            <TabsTrigger value="repayments">Trả nợ trước hạn</TabsTrigger>
            <TabsTrigger value="schedule">Lịch trả nợ</TabsTrigger>
            <TabsTrigger value="charts">Biểu đồ</TabsTrigger>
            <TabsTrigger value="scenarios">Kịch bản</TabsTrigger>
            <TabsTrigger value="analysis">Phân tích</TabsTrigger>
            <TabsTrigger value="savings">Tiết kiệm</TabsTrigger>
            <TabsTrigger value="house">Mua nhà</TabsTrigger>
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
            <AdvancedMetricsCard />
          </TabsContent>

          {/* Savings tab (§23–27) */}
          <TabsContent value="savings" className="space-y-4">
            <SavingsErrorNotice />
            <SavingsPortfolioSummary />
            <SavingsAccountManager />
            <CashRequirementManager />
            <WithdrawalOptimizerPanel />
            <StrategyComparisonTable />
            <FinancialImpactPanel />
          </TabsContent>

          {/* House purchase planner tab (§28) */}
          <TabsContent value="house" className="space-y-4">
            <HousePurchasePlanner />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
