# System Architecture

## Architectural Principle

**All financial calculations are isolated from the UI layer** (PRD §21). The loan engine is a pure, framework-free financial library that can be used anywhere (web, mobile, backend, scripting). The UI never performs math.

PRD §23–28 (savings/withdrawal/house-purchase planning) add a **second, sibling**
pure library — `src/lib/savings-engine/` — under the same principle. It is not
a layer "on top of" the loan engine; see **Dependency Direction** below.

## Dependency Direction (savings-engine ↔ loan-engine)

```
savings-engine  ──imports──▶  loan-engine (leaf modules only)
     ▲                              │
     │                              ✕ (never)
     └──────────────────────────────┘
```

- `savings-engine` MAY import loan-engine's pure leaf modules: `decimal-config.ts`
  (the shared `Decimal` singleton), `money.ts` (`toDec`/`fromDec`), `date.ts`
  (`parseDate`/`toISODate`/`monthsBetween`), and type-only imports
  (`RepaymentMethod`, `Schedule`) — this keeps money/date semantics identical
  across both engines without duplicating them.
- `loan-engine` **never** imports from `savings-engine` — the dependency arrow
  is strictly one-way. This is enforced by convention/review, not a lint rule;
  `savings-engine/index.ts`'s doc comment states the rule for future
  contributors. A violation would create a circular module dependency and
  couple loan amortization to a feature (savings/house planning) it should
  never need to know about.
- `house-purchase-engine.ts` is the one place the two domains meet: it calls
  `generateSchedule()` (loan-engine) to build the mortgage timeline inside the
  §28 projection — a savings-engine module calling INTO loan-engine, which is
  the allowed direction.

## Data Flow

```
┌─────────────────────────────────────────────────────────┐
│ INPUT                                                   │
│ Loan Config + Early Repayments + Scenarios              │
│ (stored in Zustand store → LocalStorage)                │
└────────────────────┬────────────────────────────────────┘
                     │
         ┌───────────▼────────────┐
         │  COMPUTATION LAYER     │
         │  (pure functions)      │
         │  src/lib/loan-engine/  │
         └───────────┬────────────┘
                     │
        ┌────────────┴──────────────┐
        │ useDerived Hook           │
        │ (useMemo recalculation)   │
        └────────────┬──────────────┘
                     │
         ┌───────────▼───────────┐
         │ OUTPUT                │
         │ Schedule              │
         │ Metrics               │
         │ Charts Data           │
         │ Recommendations       │
         └───────────┬───────────┘
                     │
         ┌───────────▼───────────┐
         │ UI COMPONENTS         │
         │ (read-only display)   │
         └───────────────────────┘
```

### Key Points

1. **Input Storage:** `use-loan-store.ts` (Zustand + persist/localStorage)
   - Stores only **inputs**: config, early repayments, scenarios, investment params
   - Never stores derived results (schedules, metrics)
   - Persists to LocalStorage automatically

2. **Recomputation:** `use-derived.ts` (useMemo hook)
   - Triggered whenever inputs change
   - Calls loan engine functions
   - Returns fresh schedules, metrics, recommendations
   - Ensures no stale cached data

3. **Engine Layer:** `src/lib/loan-engine/` (pure functions)
   - Zero UI dependency
   - All types exported via `index.ts` barrel
   - Functions accept TypeScript types, return results
   - No React hooks, no Next.js imports

4. **UI Components:** Client components that read from `use-derived` hook
   - Display-only; never call engine directly
   - Never perform math
   - Props passed down as computed values

## Module Map

### `/src/lib/loan-engine/` — Pure Financial Library

| Module | Purpose | PRD Ref |
|--------|---------|---------|
| `types.ts` | Domain types (LoanConfig, Schedule, Scenario, etc.) | §4–§19 |
| `decimal-config.ts` | Decimal.js singleton setup (ROUNDING_MODE, precision) | - |
| `money.ts` | Money helpers (toDec, fromDec, clampZero) | - |
| `date.ts` | Date helpers (parseDate, addMonthsISO, monthsBetween, loanYearOf) | - |
| `interest-engine.ts` | Fixed & floating rate logic; `getRateForDate()`, `monthlyRate()` | §5 |
| `penalty-engine.ts` | Early repayment penalty calculation | §7 |
| `loan-engine.ts` | **Core:** EMI/equal-principal amortization, early repayment, recalculation modes, floating-rate recomputation | §6, §8, §9, §10 |
| `metrics-engine.ts` | NPV, IRR, effective cost, savings, break-even time | §19 |
| `scenario-engine.ts` | Strategy execution (fixed-annual, bonus, threshold, lump-after-years) | §14 |
| `investment-engine.ts` | Repay-vs-invest comparison | §18 |
| `chart-engine.ts` | Aggregate schedule data for Recharts (yearly interest, monthly cash flow, principal decay) | §13 |
| `index.ts` | **Public barrel export** — UI imports only from here | - |

Not shown above (added since, same purity rules): `schedule-helpers.ts` (EMI/
early-repayment helpers split out of `loan-engine.ts`), `recommendation-engine.ts`
(early-repayment recommendation split out of `scenario-engine.ts`) — both purely
file-size splits, not new architectural layers.

### `/src/lib/savings-engine/` — Pure Financial Library, §23–28 (sibling to loan-engine)

| Module | Purpose | PRD Ref |
|--------|---------|---------|
| `types.ts` | Domain types (SavingsAccount, WithdrawalPlan, StrategyComparison, HousePlanInputs, CashFlowRow, etc.) | §23–28 |
| `term-deposit-engine.ts` | Actual/365 SIMPLE interest accrual — see code-standards.md "Day-Count Convention" | §23 |
| `early-withdrawal-engine.ts` | Early-withdrawal cost by rule kind; auto-renew past-maturity warning (F7) | §23 |
| `withdrawal-descriptor.ts` | Shared per-line withdrawal shape builder (DRY between optimizer & requirement planner) | - |
| `withdrawal-optimizer.ts` | `optimizeWithdrawals()` (single requirement), `compareWithdrawalStrategies()` (4 strategies + recommendation) | §25–26 |
| `cash-requirement-engine.ts` | `planCashRequirements()` — plans across ALL cash requirements together | §24 |
| `financial-impact.ts` | `computeFinancialImpact()` — down-payment funding gap → resulting loan/payment/net-worth | §27 |
| `house-purchase-cashflow.ts` | Monthly cash-flow + net-worth projection helper (split out for file-size) | §28 |
| `house-purchase-engine.ts` | `planHousePurchase()` — orchestrates withdrawal plan + `generateSchedule()` (loan-engine) + cash-flow + actions + feasibility | §28 |
| `index.ts` | **Public barrel export** — UI/store imports only from here | - |

### `/src/lib/io/` — Import/Export

| Module | Purpose |
|--------|---------|
| `json-state.ts` | Serialize/deserialize & validate full PersistedState (all slices) to/from JSON |
| `csv-export.ts` | Loan schedule/scenarios/charts → CSV rows; exports the shared, hardened `toCsv` (F10 CSV-injection guard) |
| `savings-csv-export.ts` | Savings/withdrawal/strategy/house-cashflow → CSV rows, reusing the same hardened `toCsv` |
| `download.ts` | Client-side file download helper |
| `index.ts` | Barrel export (JSON, CSV, savings-CSV) |

### `/src/store/` — State Management

| File | Purpose |
|------|---------|
| `use-loan-store.ts` | Zustand store (ALL input slices + persistence, `version: 3`); single source of truth |
| `use-derived.ts` | useMemo hook that calls loan-engine & returns computed schedules/metrics |
| `use-derived-savings.ts` | useMemo hook for §23–27 (portfolio/optimizer/impact); try/catch → error state (F5) |
| `use-derived-house-plan.ts` | useMemo hook for §28 full house-purchase plan; try/catch → error state (F5) |
| `normalize-persisted-state.ts` | Coerce/drop malformed persisted dates on every rehydrate/migrate (F4) |
| `default-loan.ts` | Hardcoded DEFAULT_CONFIG, DEFAULT_INVESTMENT, DEFAULT_HOUSE_PLAN for reset |

### `/src/components/` — React UI

| Folder | Components | Purpose |
|--------|------------|---------|
| `config/` | LoanConfigForm, InterestConfigForm, PenaltyConfigForm | Loan input forms |
| `dashboard/` | SummaryCardsHydrated | KPI cards (interest saved, net savings, months reduced) |
| `schedule/` | ScheduleTable | Paginated repayment timeline with highlights |
| `charts/` | RemainingPrincipalChart, InterestYearlyChart, CashFlowMonthlyChart, InterestVsPrincipalChart | Recharts visualizations |
| `analysis/` | WhatIfPanel, BreakEvenView, RecommendationCard, InvestmentComparison | Decision-support views |
| `repayments/` | EarlyRepaymentManager | CRUD for early repayments |
| `scenarios/` | ScenarioManager, ScenarioComparisonTable, StrategyEditor | Scenario creation & comparison |
| `savings/` | SavingsAccountManager, CashRequirementManager, WithdrawalOptimizerPanel, StrategyComparisonTable, FinancialImpactPanel, ApplyToLoanDialog | §23–27 term deposits, cash requirements, withdrawal planning, down-payment impact |
| `house/` | HousePurchasePlanner, HousePlanCashflowTable, HousePlanNetworthChart, HousePlanActions | §28 full house-purchase planner |
| `io/` | ImportExportBar, SavingsCsvExportButtons | JSON/CSV export, JSON import, savings/house CSV export |
| `ui/` | Button, Card, Input, Select, Dialog, Tabs, Table, Label, Badge, SectionLabel | shadcn/ui primitives |

### `/src/app/` — Next.js App Router

| File | Purpose |
|------|---------|
| `layout.tsx` | Root HTML, CSS imports, fonts |
| `page.tsx` | **Main page** — tabbed layout shell importing all components |

## Data Persistence Model

### Stored (Inputs Only)

`PersistedState` saved to LocalStorage key **`fdp-state-v1`** (never renamed —
renaming would orphan every existing user's data; only `version` bumps),
currently at **`version: 3`**:
```typescript
{
  config: LoanConfig,               // loan amount, term, rates, penalties
  extras: EarlyRepayment[],         // user's early repayments
  scenarios: Scenario[],            // user's scenarios & strategies
  activeScenarioId: string | null,  // which scenario is being viewed
  investmentParams: InvestmentParams,
  savingsAccounts: SavingsAccount[],      // §23 term-deposit portfolio (v2+)
  cashRequirements: CashRequirement[],    // §24 future cash needs (v2+)
  housePlan: HousePlanInputs,             // §27 minimal slice (v2) extended to full §28 (v3)
}
```

**Version history:** v1 = loan-only fields; v2 (P4) added `savingsAccounts`,
`cashRequirements`, and the minimal §27 `housePlan` (purchasePrice/downPayment/
downPaymentRequirementId/preApplyLoanAmount/appliedLoanAmount); v3 (P5) extends
`housePlan` to the full §28 planner (purchaseDate, mortgage, currentCash,
monthlyIncome/Expenses, horizonMonths, optional bonus/salaryIncrease/
investmentPortfolio). No version-conditional migration branch exists —
`normalizePersistedState` handles every version generically via per-field
`??=`-style defaulting against `DEFAULT_HOUSE_PLAN`, so a v1 or v2 file loads
correctly under today's v3 code without special-casing the jump.

### Recomputed (Never Stored)

Derived every time inputs change:
- `use-derived.ts` → Schedule, savings comparison, metrics (NPV/IRR/break-even), recommendations, chart aggregates
- `use-derived-savings.ts` → Portfolio totals, multi-requirement plan, optimizer plan, strategy comparison, financial impact (§23–27)
- `use-derived-house-plan.ts` → Full monthly cash-flow + net-worth + mortgage timeline + recommended actions (§28)

### Design Rationale

- **Inputs only:** LocalStorage stays small (~10–100 KB)
- **No cached results:** Eliminates stale-data bugs
- **Deterministic:** Same inputs always produce same results
- **Portable:** State JSON can be shared/versioned without recalc details

## Date-Safety Layer (F4 Critical)

A single malformed ISO date string must never crash a render or corrupt a
schedule. Four cooperating layers enforce this, from strictest (engine) to
most forgiving (render):

1. **`parseDate()` throws** (`loan-engine/date.ts`) — the engine is
   deterministic by contract; it never silently substitutes "today" for a bad
   date, which would make schedules non-reproducible. This is safe only
   because every other layer below keeps bad dates from ever reaching it.
2. **Import validators** (`io/json-state.ts`) — `isIsoDate()` rejects a
   structurally-valid-but-unparseable date string with a clear `ImportError`
   BEFORE it enters the store; every date field on every slice (config,
   extras, savingsAccounts, cashRequirements, housePlan incl. nested
   bonus/salaryIncrease dates) is checked.
3. **Rehydrate/migrate normalization** (`store/normalize-persisted-state.ts`)
   — `json-state.ts` only guards the IMPORT path; Zustand's `persist`
   middleware reads straight from LocalStorage on every app load WITHOUT
   going through it. `normalizePersistedState` re-validates on every
   rehydrate AND on every version migration: an invalid `config.startDate` /
   `housePlan.purchaseDate` coerces to today/default; a bad record inside
   `extras`/`savingsAccounts`/`cashRequirements` is DROPPED (never blocks the
   rest of the collection); a bad optional sub-object date
   (`expectedBonus.date`, `salaryIncrease.effectiveDate`) drops just that
   sub-object. Runs on EVERY rehydrate, not only on a version bump, since
   `migrate` only fires when the persisted version differs.
4. **App-level error boundary + lenient display formatters** — `formatDate()`/
   `formatMonthYear()` (`loan-engine/date.ts`) catch `parseDate`'s throw and
   degrade to `"—"` for display-only contexts; an app-level error boundary is
   the last-resort net if a future code path still manages to feed a bad date
   into the engine.

`useDerivedSavings`/`useDerivedHousePlan` add a fifth, feature-local net (F5):
every engine call is wrapped in try/catch, converting an unexpected throw
(e.g. a date that slipped past all four layers above, or any other malformed
persisted field a future schema gap didn't anticipate) into a `DerivedSavingsError`/
`DerivedHousePlanError` the UI renders as a fixable message — the Savings/House
tab must never go blank from a single bad record.

## §27 `config.amount` Write-Back Flow (F15d)

The Financial Impact panel (§27) can write its computed `loanAmountNeeded`
directly into `LoanConfig.amount` ("Apply to loan") so the rest of the app
(schedule, scenarios, charts) reflects the house-purchase-driven loan size:

```
FinancialImpactPanel "Apply"
    │
    ├─ snapshot current LoanConfig.amount → housePlan.preApplyLoanAmount (F15d revert point)
    ├─ write computeFinancialImpact().loanAmountNeeded → LoanConfig.amount
    └─ record it → housePlan.appliedLoanAmount (staleness comparison baseline)

Every re-render of FinancialImpactPanel:
    live loanAmountNeeded !== housePlan.appliedLoanAmount?
        → yes: render a staleness badge ("plan changed since last Apply")
        → no:  no badge, Apply is up to date

"Revert" button: LoanConfig.amount ← housePlan.preApplyLoanAmount (one-click undo)
```

This keeps the write-back **explicit and reversible** — the impact panel never
silently mutates the loan config on every render (which would fight the user's
own manual edits to `LoanConfig.amount`); it only happens on an explicit
"Apply" click, and always leaves an undo path via `preApplyLoanAmount`.

## Hydration Guard Pattern

Client components that read store state wrap hydration check:
```typescript
const HydratedComponent = () => {
  const hasHydrated = useLoanStore(s => s.hasHydrated);
  if (!hasHydrated) return null;
  return <ComponentUI />;
};
```

Prevents hydration mismatches in Next.js (server-renders empty, client fills on mount).

## Money Discipline

**Rule:** All money is `string` on the wire (JSON, props), parsed to `Decimal` internally.

- `LoanConfig.amount: "1500000000"` (string)
- Engine parses → `Decimal("1500000000")`
- Computation stays in Decimal
- Results serialize back to strings
- Prevents IEEE 754 float creep

Example:
```typescript
const balance = toDec(config.amount);     // string → Decimal
const interest = balance.times(monthlyRate);  // Decimal math
const interestStr = fromDec(interest);    // Decimal → string for JSON
```

## Test Coverage

45+ unit tests in `src/lib/loan-engine/*.test.ts`:
- Interest calculation (fixed, floating, rate changes)
- Penalties (percent-of-extra, percent-of-remaining, fixed-fee)
- Loan amortization (EMI, equal-principal, early repayment)
- Recalculation modes (reduce-term, reduce-payment)
- Metrics (NPV, IRR, break-even)
- Scenario strategies

No UI tests (React component snapshot tests excluded per plan). Engine math is verified.

## Build & Deployment

- **Build:** `npm run build` generates `.next/` static export
- **Output:** Static HTML/JS (no API routes, no server)
- **Deployment:** Any static host (Vercel, Netlify, S3, etc.)
- **TypeScript:** `tsc --noEmit` passes in strict mode

## Performance Considerations

1. **Schedule generation:** O(n) where n = loan term in months (~360 for 30-year loan)
2. **IRR bisection:** ~20–30 iterations per calculation (converges fast)
3. **useMemo:** Recomputes only when inputs change (no unnecessary recalc)
4. **Chart aggregation:** O(n) to bin schedule rows by month/year
5. **localStorage:** ~10–50 KB per save (small, fast)

For a 30-year 1B VND loan with 10 early repayments and 3 scenarios, full recomputation takes <100ms on modern device.

## Extension Architecture

The engine design enables future features without touching UI:
- **Multiple loans:** Wrap engine calls in a loop over loan array
- **Refinancing:** Add `refinanceEngine.ts` that swaps loan mid-term
- **Weekly/bi-weekly repay:** Adjust `interest-engine.ts` period logic
- **Bank rules:** Parameterize penalty & rate logic
- **Cloud sync:** Replace localStorage with API sync in `use-loan-store.ts`
- **Mobile:** Reuse entire `loan-engine/` in React Native
- **AI recommendations:** Add `ai-engine.ts` consuming scenario & investment outputs

No UI refactor needed.
