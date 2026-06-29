# Phase 07 — Scenario, Investment & Chart Engines

**Priority:** High · **Status:** not-started · **Depends on:** 05, 06

## Overview
Orchestration layer on top of loan + metrics: run multiple strategies (§14), compare repay-vs-invest
(§18), and shape engine output into chart-ready datasets (§13). Plus the recommendation logic (§17).

## Scenario engine (`scenario-engine.ts`)
A scenario = `LoanConfig` + a repayment **strategy** that generates `EarlyRepayment[]`.
Strategies from PRD §14:
- `none` — no extra repayments.
- `fixed-annual` — repay X every year on a chosen month.
- `bonus` — repay a given amount on specific dates (annual bonus).
- `threshold` — repay whenever cumulative savings exceed a threshold (needs a savings-accrual assumption input).
- `lump-after-years` — repay all available funds after N years.
```ts
buildRepayments(strategy: Strategy, config: LoanConfig): EarlyRepayment[]
runScenario(config, strategy): { schedule: Schedule; totals: Totals }
compareScenarios(baseline, scenarios[]): ScenarioComparison   // side-by-side metrics
```

## Investment engine (`investment-engine.ts`) — §18
Compare Option A (repay loan) vs Option B (invest the same money).
Inputs: expected return %, tax %, inflation %, horizon.
- **Repay path:** net worth = property equity gained via reduced loan balance − interest paid.
- **Invest path:** money compounds at after-tax return; loan runs its baseline course.
- Compare **net worth** at horizon; optionally show real (inflation-adjusted) values.
```ts
compareRepayVsInvest(config, amount, params): {
  repay: { interestPaid; loanBalance; netWorth };
  invest: { investmentGain; loanBalance; netWorth };
  recommendation: 'repay' | 'invest'; rationale: string;
}
```

## Recommendation logic (§17) — lives here, consumed by UI
Given penalty, interest saved, net savings, break-even → emit a structured recommendation:
`{ recommended: boolean; headline: string; reasons: string[] }`. Rule of thumb: recommend early
repayment when net savings > 0 AND break-even < remaining penalty period; otherwise not recommended.

## Chart engine (`chart-engine.ts`) — §13
Pure transforms `Schedule -> Recharts datasets`:
- `remainingPrincipalSeries(baseline, optimized)` — original vs optimized line.
- `interestPaidYearly(schedule)` — yearly bar.
- `cashFlowMonthly(schedule)` — scheduled + extra + penalty.
- `interestVsPrincipal(schedule)` — stacked composition.

## Success criteria
- Each strategy produces a valid `EarlyRepayment[]`; compareScenarios returns aligned metrics.
- Repay-vs-invest recommendation flips correctly when return rate crosses the loan rate.
- Chart datasets are plain serializable arrays (no Decimal leaking to UI — convert to number for display).

## Todo
- [ ] scenario strategies + runScenario + compareScenarios
- [ ] investment compare + recommendation
- [ ] recommendation logic (§17)
- [ ] chart transforms (4 charts)
- [ ] unit tests for strategy generation + recommendation flip
