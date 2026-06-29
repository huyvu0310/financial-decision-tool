# Phase 11 — UI: Scenarios, What-if, Break-even, Investment & Recommendations

**Priority:** High · **Status:** not-started · **Depends on:** 07, 10

## Overview
The decision-support surface — what separates this from a calculator (§14–§18).

## Scenario management (§14)
- Create/name multiple scenarios (config + strategy). Examples: no repayment, repay 50M/year,
  repay annual bonus, repay when savings > 300M, repay all investments after 5 years.
- Side-by-side comparison table: total interest, total payment, penalty, end date, net savings
  per scenario (from `compareScenarios`).

## What-if analysis (§15)
- Quick input "what if I repay X today?" with presets (20M / 50M / 100M / 500M) + custom.
- Instant output: interest saved, penalty, net savings, loan shortened, break-even — recomputed live.

## Break-even analysis (§16)
- Show penalty paid, monthly interest saved, break-even months, and the crossover explanation
  ("after N months, interest saved exceeds penalty"). Optional small chart of cumulative saved vs penalty.

## Financial recommendation (§17)
- Render the structured recommendation from the engine: recommended yes/no, headline, reasons
  (penalty %, interest saved, net savings, break-even). Color-code recommended vs not.

## Investment comparison (§18)
- Inputs: expected return, tax, inflation, horizon.
- Comparison table (Repay vs Invest): interest paid, investment gain, loan balance, net worth.
- Auto-recommend the better strategy with rationale.

## Implementation notes
- All numbers from engine selectors; components only format & display.
- What-if should not mutate persisted state — compute on a transient copy (`generateSchedule` with a temp extra).

## Success criteria
- Scenarios compare side-by-side correctly.
- What-if updates instantly without persisting the hypothetical.
- Break-even + recommendation reflect engine output and flip appropriately.
- Investment table + recommendation correct across return/tax/inflation changes.

## Todo
- [ ] scenario CRUD + comparison table
- [ ] what-if panel (presets + custom, transient compute)
- [ ] break-even view
- [ ] recommendation card (§17)
- [ ] investment comparison table + auto-recommendation
