# Phase 5 — House Purchase Planner Engine + Tests + UI (§28)

## Context Links
- PRD §28 (House Purchase Planner)
- Domain research: `research/researcher-01-savings-withdrawal-domain.md` (§5, §6, §8)
- Red team: `reports/red-team-260706-1432-consolidated-findings.md` (F2, F3, F8, F15)
- Engines: Phase 3 (optimizer, `computeFinancialImpact`), loan-engine (`generateSchedule`)
- Depends on: Phase 3, Phase 4

## Overview
- **Priority:** P1 (capstone)
- **Status:** completed
- **Description:** Model an entire house purchase: combine savings, currentCash, bonus,
  salary increase, investment portfolio, and a mortgage into a month-by-month cash-flow
  + net-worth projection with dated recommended actions (§28). Pure engine + thin UI.

## Red-team deltas folded in
- **F2 (Critical):** cash-flow ledger MUST (a) apply the withdrawal plan to a
  post-withdrawal account set BEFORE building the timeline, (b) credit `withdrawnCash`
  as an explicit purchase-month INFLOW (else every savings-funded plan shows a phantom
  purchase-month deficit), (c) define t0 alignment explicitly. Withdrawn deposits must
  NOT phantom-credit their full maturityValue later.
- **F8 (High):** do NOT optimize withdrawals for the FULL down payment. `amountFromSavings
  = max(0, downPayment − projectedCashAtPurchase)` where projectedCash = currentCash +
  pre-purchase net monthly surplus + pre-purchase bonus. Cash-rich user breaks zero
  deposits (PRD §25 Priority 1).
- **F3 (Critical):** this phase EXTENDS the housePlan slice (added in P4 at v2) with the
  §28 fields and bumps persist to **version 3** with its OWN migrate step; key stays
  `fdp-state-v1`. `validateHousePlan` EXTENDED here for the new fields.
- **F15 (Medium):** add §28 **Investment Portfolio** input (simple appreciating balance
  into net worth); WIRE bonus into `generateSchedule` as an `EarlyRepayment` if the plan
  recommends "use bonus for early repayment" (else drop that action — no fabricated
  advice); specify the FULL mortgage `LoanConfig` mapping; §27 apply-undo already in P4.

## Key Insights
- Orchestration, not new primitives: reuse `optimizeWithdrawals`, `generateSchedule`,
  `maturityValue`, `computeFinancialImpact`.
- Net worth (research §5.1) = cash + deposit principal held + investment portfolio +
  property equity − outstanding debt. Property equity = purchasePrice − outstanding loan.
- Recommended actions derive from the plan timeline (withdrawal lines, bonus month,
  deposit maturities/renewals), never hard-coded.

## Requirements
Functional:
1. `HousePlanInputs` (extends P4's HousePlanCore): purchasePrice, downPayment,
   purchaseDate, mortgage {termYears, interestRate, repaymentMethod}, currentCash,
   expectedBonus?{amount,date}, salaryIncrease?{amount,effectiveDate},
   investmentPortfolio?{balance, annualReturnPct}, monthlyIncome, monthlyExpenses,
   emergencyFundMonths=6, horizonMonths (≤600).
2. Outputs: cash-flow timeline, loan timeline, savings timeline (remaining deposits),
   net-worth projection, dated recommended actions, feasibility + deficitMonths,
   withdrawalPlan.

Non-functional: pure engine; files < ~200 lines (split cash-flow builder); tested incl.
conservation-of-cash; UI reads from a derived hook.

## Architecture
```
src/lib/savings-engine/
  house-purchase-engine.ts     # planHousePurchase(inputs, accounts) → HousePurchasePlan
  house-purchase-cashflow.ts   # buildCashFlowRows (helper, keeps file <200)
  house-purchase-engine.test.ts
src/store/
  use-derived-house-plan.ts    # useMemo → planHousePurchase (try/catch, mirrors F5)
src/components/house/
  house-purchase-planner.tsx   # inputs + orchestration shell
  house-plan-cashflow-table.tsx
  house-plan-networth-chart.tsx
  house-plan-actions.tsx
```
Dependency: `house-purchase-engine` → loan-engine (`generateSchedule`) + savings-engine
(optimizer, term-deposit, `computeFinancialImpact`). One-directional. Pure.

## Data flow (F2 + F8)
```
1. projectedCashAtPurchase = currentCash + Σ pre-purchase monthly surplus + pre-purchase bonus
2. amountFromSavings = max(0, downPayment − projectedCashAtPurchase)          # F8
3. withdrawalPlan = optimizeWithdrawals(accounts, amountFromSavings, purchaseDate)
4. postWithdrawalAccounts = accounts with each line's `remaining` applied       # F2b
5. impact = computeFinancialImpact(mortgageConfig, params, withdrawalPlan)      # explicit step (F9)
6. loanAmount = impact.loanAmountNeeded
7. loanTimeline = generateSchedule(mortgageConfig{amount: loanAmount, ...})
8. cashFlow = buildCashFlowRows(inputs, withdrawalPlan, loanTimeline, postWithdrawalAccounts)
   - purchase month inflow += withdrawalPlan.totalWithdrawn                     # F2a
   - deposit maturities use postWithdrawalAccounts only (no phantom credit)     # F2b
9. actions, feasibility, deficitMonths
```
**t0 alignment (F2c):** cash-flow month 1 = the month of `today` (date-only); the
purchase and loan row 1 align to `purchaseDate`'s month offset from month 1. Document
this mapping in a comment; test asserts the down-payment outflow and withdrawal inflow
land in the SAME month.

## Mortgage LoanConfig mapping (F15c)
<!-- Updated: Validation Session 1 - mortgage penalty REUSES store config.penalty (user decision), not a zero-penalty default -->
```
{ amount: loanAmountNeeded, startDate: purchaseDate, termYears: mortgage.termYears,
  repaymentMethod: mortgage.repaymentMethod, currency: "VND",
  interest: { type: "fixed", fixedRate: mortgage.interestRate },
  penalty: config.penalty,   # REUSE the store's configured bank penalty rules (validated decision)
  recalcMode: "reduce-term" }   # pinned
```
`planHousePurchase` therefore takes the current `config.penalty` as a parameter (engine
stays pure — the hook passes it from the store). Consistency rationale: the house
mortgage IS the loan being planned; bonus-prepayment penalty in the house projection
must match the Dashboard for the same loan. Test pins this mapping with a non-empty
penalty fixture (bonus prepayment inside a penalty year incurs the configured penalty).

## Types (add to types.ts)
```ts
export interface HousePlanInputs extends HousePlanCore {
  purchaseDate: string;
  mortgage: { termYears: number; interestRate: number; repaymentMethod: RepaymentMethod };
  currentCash: string;
  expectedBonus?: { amount: string; date: string };
  salaryIncrease?: { amount: string; effectiveDate: string };
  investmentPortfolio?: { balance: string; annualReturnPct: number };  // F15a
  monthlyIncome: string; monthlyExpenses: string;
  emergencyFundMonths?: number; horizonMonths: number;
}
export interface CashFlowRow {
  month: number; date: string; opening: string;
  salary: string; bonus: string; withdrawalProceeds: string;  // F2a
  depositMaturities: string; depositInterest: string; investmentGrowth: string;
  downPayment: string; loanPayment: string; livingExpenses: string;
  closing: string; netWorth: string; isDeficit: boolean;
}
export interface RecommendedAction { date: string; action: string; }
export interface HousePurchasePlan {
  cashFlow: CashFlowRow[]; loanTimeline: Schedule; withdrawalPlan: WithdrawalPlan;
  actions: RecommendedAction[]; feasible: boolean; deficitMonths: number[];
}
```

## Related Code Files
**Create:**
- `src/lib/savings-engine/house-purchase-engine.ts`
- `src/lib/savings-engine/house-purchase-cashflow.ts`
- `src/lib/savings-engine/house-purchase-engine.test.ts`
- `src/store/use-derived-house-plan.ts`
- `src/components/house/house-purchase-planner.tsx`
- `src/components/house/house-plan-cashflow-table.tsx`
- `src/components/house/house-plan-networth-chart.tsx`
- `src/components/house/house-plan-actions.tsx`

**Modify:**
- `src/lib/savings-engine/types.ts` + `index.ts` — extend HousePlanInputs + house types
- `src/store/use-loan-store.ts` — extend housePlan slice fields; bump `version: 3` +
  own migrate (default new fields); extend `setHousePlan`
- `src/lib/io/json-state.ts` — EXTEND `validateHousePlan` for §28 fields (caps, ISO,
  domain: horizonMonths ≤ 600, termYears ≤ 50, rates 0–100)
- `src/store/default-loan.ts` — extend DEFAULT_HOUSE_PLAN with §28 defaults
- `src/app/page.tsx` — add "Mua nhà" (House) tab

**Do NOT create** `use-house-plan.ts` (slice of existing store — F3).

## Implementation Steps
1. **Types** — extend housePlan types; export from barrel.
2. **Persist v3 (F3).** In `use-loan-store.ts` add §28 fields to housePlan; bump
   `version: 3`; migrate: from <3 default the new housePlan fields via `??=`. Key stays
   `fdp-state-v1`. Extend `normalizePersistedState` for new date fields (purchaseDate,
   bonus.date, salaryIncrease.effectiveDate).
3. **validateHousePlan extension (F10/F3).** In `json-state.ts` extend for §28 fields:
   purchaseDate/bonus.date/salaryIncrease.effectiveDate `isIsoDate`; currentCash/
   bonus.amount/investmentPortfolio.balance decimal 0…1e15; horizonMonths 1…600;
   termYears 1…50; interestRate/annualReturnPct 0–100; repaymentMethod ∈ enum.
4. **house-purchase-cashflow.ts (F2).** `buildCashFlowRows(inputs, withdrawalPlan,
   loanSchedule, postWithdrawalAccounts)`: iterate months 1..horizon. Per month:
   salary (salaryIncrease after effectiveDate), bonus (its month), withdrawalProceeds
   (= withdrawalPlan.totalWithdrawn in the purchase month — F2a), deposit maturities
   (postWithdrawalAccounts maturing that month → maturityValue of REMAINING principal —
   F2b, no phantom credit), deposit interest (payout modes), investmentGrowth
   (portfolio balance × annualReturn/12 — F15a), downPayment (purchase month outflow),
   loanPayment (loan row), livingExpenses; closing = opening + inflows − outflows;
   carry; netWorth per formula; isDeficit = closing < emergency reserve (or < 0). Keep
   < 200 lines.
5. **house-purchase-engine.ts (F8/F2/F9/F15b).** `planHousePurchase(inputs, accounts)`:
   - Pre-pass: compute `projectedCashAtPurchase` (currentCash + pre-purchase surplus +
     pre-purchase bonus). `amountFromSavings = max(0, downPayment − projectedCash)`.
   - `withdrawalPlan = optimizeWithdrawals(accounts, amountFromSavings, purchaseDate)`.
   - `postWithdrawalAccounts` = apply each line `remaining` (drop drained).
   - Build `mortgageConfig` per the mapping above; `impact = computeFinancialImpact(...)`
     (explicit step); `loanAmount = impact.loanAmountNeeded`; `loanTimeline =
     generateSchedule(mortgageConfig)`.
   - `cashFlow = buildCashFlowRows(...)`.
   - **Bonus wiring (F15b):** if a post-purchase bonus month has surplus and early
     repayment is beneficial, pass the bonus as an `EarlyRepayment` into
     `generateSchedule` AND emit the "use bonus for early repayment" action; otherwise
     DROP that action (no fabricated advice).
   - `actions`: dated — withdrawal lines ("withdraw Savings X" at purchaseDate), bonus
     (if wired), deposit maturities/renewals. Sort by date.
   - `feasible` = no deficit month AND withdrawalPlan.status === OK; `deficitMonths`.
6. **house-purchase-engine.test.ts:**
   - PRD §28 example: down payment funded from savings; mortgage = price − funded;
     ≥1 action per event.
   - **Conservation of cash (F2):** purchase-month `withdrawalProceeds` credited;
     closing = opening + inflows − outflows with no phantom deficit; withdrawn deposit
     does NOT re-credit full maturityValue later (partially-withdrawn account matures →
     inflow = maturityValue of REMAINING principal only).
   - **Cash-rich (F8):** currentCash ≥ downPayment ⇒ zero withdrawals.
   - **Mortgage mapping (F15c):** generated LoanConfig has fixed rate, REUSES the
     store's `config.penalty` (validated decision), pinned recalcMode, VND; bonus
     prepayment inside a penalty year incurs the configured penalty.
   - **Deficit detection** when expenses exceed inflows.
7. **use-derived-house-plan.ts** — `useMemo` calling `planHousePurchase(housePlan,
   savingsAccounts, config.penalty)` wrapped in try/catch → error state (mirror F5).
8. **UI** — planner (input form incl. investment portfolio) + cashflow table +
   networth chart (Recharts LineChart) + actions list. Hydration guard; no math in
   components.
9. **page.tsx** — add House tab.
10. `npm run typecheck && npm run lint && npm run test`; purity grep on the two engine
    files.

## Todo List
- [x] house-plan types (+ investmentPortfolio, withdrawalProceeds) + barrel export — F15a
- [x] Persist v3 + own migrate + normalize new dates (key fdp-state-v1) — F3
- [x] validateHousePlan §28 extension (caps/ISO/domain) — F10
- [x] house-purchase-cashflow.ts (withdrawal proceeds inflow, post-withdrawal accounts, t0) — F2
- [x] house-purchase-engine.ts (amountFromSavings pre-pass, computeFinancialImpact step, bonus wiring, mortgage mapping) — F8/F9/F15
- [x] house-purchase-engine.test.ts (conservation, cash-rich, mapping, deficit)
- [x] use-derived-house-plan hook (try/catch)
- [x] house UI (planner, cashflow table, networth chart, actions)
- [x] page.tsx House tab
- [x] typecheck / lint / test / purity green

## Success Criteria
- Given savings + currentCash + bonus + salary + investment portfolio + a purchase, the
  planner outputs cash-flow, mortgage timeline, net-worth curve, and dated actions.
- Conservation-of-cash test passes; no phantom purchase-month deficit; no double-count.
- Cash-rich user breaks zero deposits (F8); mortgage LoanConfig pins documented mapping
  (fixed rate, reused `config.penalty`, reduce-term, VND).
- Bonus-early-repayment action appears ONLY when actually wired into the schedule.
- Engine pure + tested; UI reads only from the derived hook.

## Risk Assessment
| Risk | L×I | Mitigation |
|------|-----|-----------|
| Ledger omits proceeds → false deficit (F2) | resolved | withdrawalProceeds inflow + conservation test |
| Double-count withdrawn deposit maturity (F2) | resolved | post-withdrawal account set; remaining-principal maturity test |
| Cash-rich user's deposits broken needlessly (F8) | resolved | amountFromSavings pre-pass; cash-rich test |
| Version collision with P4 (F3) | resolved | P4=v2, P5=v3 own migrate; key unchanged |
| cashflow file > 200 lines | M×L | split into house-purchase-cashflow.ts (planned) |
| Fabricated bonus-repayment advice (F15b) | resolved | wire into generateSchedule or drop action |

## Security Considerations
LocalStorage-only. house-plan inputs validated + bounded on import (horizonMonths ≤ 600
prevents runaway loops). Engine pure; try/catch in derived hook prevents render crash.

## Next Steps
Feeds P6 (export house plan CSV/JSON + docs). Engine files can be built in parallel with
P4; store/page.tsx/barrel edits sequence after P4.
