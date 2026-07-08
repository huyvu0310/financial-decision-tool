# Codebase Summary & Module Directory

## Project Structure

```
financial-decision-tool/
├── src/
│   ├── app/                          # Next.js App Router
│   │   ├── layout.tsx                # Root layout, CSS imports, fonts
│   │   └── page.tsx                  # Main single-page app (tabbed shell)
│   │
│   ├── components/                   # React UI components
│   │   ├── config/
│   │   │   ├── loan-config-form.tsx         # Loan amount, term, repayment method
│   │   │   ├── interest-config-form.tsx     # Fixed/floating rates, base-rate timeline
│   │   │   └── penalty-config-form.tsx      # Penalty rules by loan year
│   │   │
│   │   ├── dashboard/
│   │   │   └── summary-cards.tsx            # KPI cards (original/optimized/savings)
│   │   │
│   │   ├── schedule/
│   │   │   └── schedule-table.tsx           # Paginated repayment timeline
│   │   │
│   │   ├── charts/
│   │   │   ├── remaining-principal-chart.tsx    # Original vs optimized principal
│   │   │   ├── interest-yearly-chart.tsx        # Yearly interest breakdown
│   │   │   ├── cash-flow-monthly-chart.tsx      # Monthly payment composition
│   │   │   └── interest-vs-principal-chart.tsx  # Stacked interest/principal
│   │   │
│   │   ├── analysis/
│   │   │   ├── what-if-panel.tsx          # Instant simulation (repay Xm today?)
│   │   │   ├── break-even-view.tsx        # Penalty vs interest-saved timeline
│   │   │   ├── recommendation-card.tsx    # Auto-generated decision support
│   │   │   └── investment-comparison.tsx  # Repay vs invest analysis
│   │   │
│   │   ├── repayments/
│   │   │   └── early-repayment-manager.tsx   # Add/edit/delete early repayments
│   │   │
│   │   ├── scenarios/
│   │   │   ├── scenario-manager.tsx       # Create & manage scenarios
│   │   │   ├── scenario-comparison-table.tsx # Side-by-side scenario view
│   │   │   └── strategy-editor.tsx        # Strategy configuration (fixed-annual, etc.)
│   │   │
│   │   ├── savings/                      # §23–28: term deposits, withdrawal, house plan
│   │   │   ├── savings-account-form.tsx         # Add/edit a term-deposit account
│   │   │   ├── savings-account-manager.tsx      # CRUD list of accounts
│   │   │   ├── savings-portfolio-summary.tsx    # Totals: principal + accrued interest
│   │   │   ├── savings-withdrawal-rule-fields.tsx # Early-withdrawal rule sub-form
│   │   │   ├── savings-error-notice.tsx         # Renders `DerivedSavingsError` (F5)
│   │   │   ├── savings-labels.ts                # Shared Vietnamese label maps
│   │   │   ├── cash-requirement-form.tsx        # Add/edit a §24 cash requirement
│   │   │   ├── cash-requirement-manager.tsx     # CRUD list of requirements
│   │   │   ├── withdrawal-optimizer-panel.tsx   # §25 optimal withdrawal plan for one requirement
│   │   │   ├── strategy-comparison-table.tsx    # §26 compare all withdrawal strategies
│   │   │   ├── financial-impact-panel.tsx       # §27 down-payment impact + Apply/revert
│   │   │   └── apply-to-loan-dialog.tsx         # §27 "Apply to loan" confirm dialog
│   │   │
│   │   ├── house/                         # §28: full house-purchase planner
│   │   │   ├── house-purchase-planner.tsx       # Inputs form (income, bonus, mortgage, horizon)
│   │   │   ├── house-plan-cashflow-table.tsx    # Monthly cash-flow + deficit rows
│   │   │   ├── house-plan-networth-chart.tsx    # Net-worth projection chart
│   │   │   └── house-plan-actions.tsx           # Recommended-action timeline
│   │   │
│   │   ├── io/
│   │   │   ├── import-export-bar.tsx          # JSON import/export, loan CSV export, reset
│   │   │   └── savings-csv-export-buttons.tsx  # Savings/house CSV export buttons (guarded, §23–28)
│   │   │
│   │   └── ui/                           # shadcn/ui primitives
│   │       ├── button.tsx
│   │       ├── card.tsx
│   │       ├── dialog.tsx
│   │       ├── input.tsx
│   │       ├── label.tsx
│   │       ├── select.tsx
│   │       ├── table.tsx
│   │       ├── tabs.tsx
│   │       ├── badge.tsx
│   │       └── section-label.tsx
│   │
│   ├── lib/
│   │   ├── loan-engine/                # Pure financial library (PRD §21)
│   │   │   ├── types.ts                    # Domain types (LoanConfig, Schedule, Scenario, etc.)
│   │   │   ├── decimal-config.ts           # Decimal.js singleton (precision, rounding)
│   │   │   ├── money.ts                    # Helpers: toDec, fromDec, clampZero
│   │   │   ├── date.ts                     # Helpers: parseDate (THROWS on invalid ISO), toISODate,
│   │   │   │                               # addMonthsISO, monthsBetween, formatDate (lenient)
│   │   │   ├── interest-engine.ts          # Fixed/floating rate logic
│   │   │   ├── interest-engine.test.ts     # Tests: rate lookups, monthly conversion
│   │   │   ├── penalty-engine.ts           # Early repayment penalty calculation
│   │   │   ├── penalty-engine.test.ts      # Tests: penalty rules by loan year
│   │   │   ├── schedule-helpers.ts         # EMI/early-repayment helpers (split out of loan-engine.ts)
│   │   │   ├── loan-engine.ts              # Core: EMI/equal-principal, early repayment, recalc
│   │   │   ├── loan-engine.test.ts         # Tests: schedule generation, floating rates
│   │   │   ├── metrics-engine.ts           # NPV, IRR, effective cost, savings, break-even
│   │   │   ├── metrics-engine.test.ts      # Tests: financial metrics
│   │   │   ├── scenario-engine.ts          # Strategy execution (fixed-annual, bonus, etc.)
│   │   │   ├── recommendation-engine.ts    # Early-repayment recommendation (split out of scenario-engine.ts)
│   │   │   ├── investment-engine.ts        # Repay vs invest comparison
│   │   │   ├── scenario-investment.test.ts # Tests: scenarios & investment
│   │   │   ├── chart-engine.ts             # Aggregate schedule data for Recharts
│   │   │   ├── money.test.ts               # Tests: decimal arithmetic helpers
│   │   │   ├── date.test.ts                # Tests: ISO parsing/throwing, month arithmetic
│   │   │   └── index.ts                    # **PUBLIC BARREL** — UI imports only here
│   │   │
│   │   ├── savings-engine/             # Pure financial library, §23–28 (sibling to loan-engine)
│   │   │   ├── types.ts                    # SavingsAccount, WithdrawalPlan, HousePlanInputs, etc.
│   │   │   ├── term-deposit-engine.ts      # Actual/365 SIMPLE interest accrual (§23)
│   │   │   ├── term-deposit-engine.test.ts
│   │   │   ├── early-withdrawal-engine.ts  # Early-withdrawal cost by rule kind (§23)
│   │   │   ├── early-withdrawal-engine.test.ts
│   │   │   ├── withdrawal-descriptor.ts    # Shared per-line withdrawal shape helper
│   │   │   ├── withdrawal-optimizer.ts     # `optimizeWithdrawals`, `compareWithdrawalStrategies` (§25–26)
│   │   │   ├── withdrawal-optimizer.test.ts
│   │   │   ├── cash-requirement-engine.ts  # `planCashRequirements` — multi-requirement planning (§24)
│   │   │   ├── cash-requirement-engine.test.ts
│   │   │   ├── financial-impact.ts         # `computeFinancialImpact` — §27 down-payment impact
│   │   │   ├── financial-impact.test.ts
│   │   │   ├── house-purchase-engine.ts    # `planHousePurchase` — §28 orchestrator
│   │   │   ├── house-purchase-cashflow.ts  # Monthly cash-flow + net-worth projection (split out)
│   │   │   ├── house-purchase-engine.test.ts
│   │   │   └── index.ts                    # **PUBLIC BARREL** — UI/store import only here
│   │   │
│   │   ├── io/
│   │   │   ├── json-state.ts           # `exportStateJson`/`parseStateJson` — full PersistedState
│   │   │   │                           # (all slices, incl. savings/house), domain+bounds validated
│   │   │   ├── json-state.test.ts      # Tests: JSON round-trip, legacy v1/v2 compat, validation
│   │   │   ├── csv-export.ts           # Loan schedule/scenarios/charts → CSV; HARDENED shared
│   │   │   │                           # `toCsv`/escaper (F10 CSV-injection guard, exported for reuse)
│   │   │   ├── savings-csv-export.ts   # Savings/withdrawal/strategy/house-plan → CSV (§23–28)
│   │   │   ├── savings-csv-export.test.ts
│   │   │   ├── download.ts             # Client-side file download (downloadCsv/downloadJson)
│   │   │   └── index.ts                # Barrel export
│   │   │
│   │   └── utils.ts                    # General utilities (cn() for Tailwind)
│   │
│   └── store/
│       ├── use-loan-store.ts           # Zustand store (all input slices + persist/localStorage, v3)
│       ├── use-derived.ts              # useMemo hook (loan engine recomputation)
│       ├── use-derived-savings.ts      # useMemo hook (§23–27: portfolio, optimizer, impact; F5 error-state)
│       ├── use-derived-house-plan.ts   # useMemo hook (§28 full house-purchase plan; F5 error-state)
│       ├── normalize-persisted-state.ts # Coerce/drop malformed persisted dates on every rehydrate (F4)
│       ├── normalize-persisted-state.test.ts
│       └── default-loan.ts             # DEFAULT_CONFIG, DEFAULT_INVESTMENT, DEFAULT_HOUSE_PLAN
│
├── public/                             # Static assets (if any)
├── .next/                              # Build output (not versioned)
├── node_modules/                       # Dependencies (not versioned)
│
├── package.json                        # Dependencies, scripts
├── tsconfig.json                       # TypeScript config (strict mode)
├── tailwind.config.ts                  # TailwindCSS setup
├── postcss.config.mjs                  # PostCSS (Tailwind)
├── next.config.mjs                     # Next.js config
├── vitest.config.ts                    # Vitest test runner config
├── .eslintrc.json                      # ESLint config (Next.js defaults)
├── components.json                     # shadcn/ui config
├── PRD.md                              # Product Requirements Document
├── README.md                           # Project README
└── docs/                               # Documentation
    ├── project-overview-pdr.md         # Product & features overview
    ├── system-architecture.md          # Architecture, data flow, modules
    ├── code-standards.md               # Naming, types, patterns, best practices
    └── codebase-summary.md             # This file
```

## Module Inventory & Purposes

### Engine: Pure Financial Library (`src/lib/loan-engine/`)

**Principle:** Zero React/Next.js imports. All functions are pure and testable in isolation.

| File | Exports | Purpose | Tests |
|------|---------|---------|-------|
| `types.ts` | 16+ types | Domain types: LoanConfig, InterestConfig, PenaltyConfig, Schedule, Scenario, Strategy, InvestmentParams | — |
| `decimal-config.ts` | `Decimal` | Decimal.js singleton with ROUND_HALF_UP, precision 20 | — |
| `money.ts` | `toDec()`, `fromDec()`, `clampZero()`, `ZERO`, `ONE` | Convert string ↔ Decimal, handle rounding artifacts | `money.test.ts` |
| `date.ts` | `parseDate()`, `addMonthsISO()`, `monthsBetween()`, `loanYearOf()` | ISO date arithmetic & loan-year logic | — |
| `interest-engine.ts` | `getRateForDate()`, `monthlyRate()` | Fixed & floating rate resolution; base-rate timeline lookup | `interest-engine.test.ts` |
| `penalty-engine.ts` | `computePenalty()` | Calculate early repayment penalty (percent-of-extra, percent-of-remaining, fixed-fee) | `penalty-engine.test.ts` |
| `schedule-helpers.ts` | `computeEmi()`, early-repayment helpers | Pure helpers used by `generateSchedule` (split out to stay under the file-size guideline) | — |
| `loan-engine.ts` | `generateSchedule()` | **Core.** Generate month-by-month amortization (EMI/equal-principal), apply early repayments with penalties, handle floating-rate recalc, reduce-term/reduce-payment modes | `loan-engine.test.ts` |
| `metrics-engine.ts` | `calculateMetrics()`, `calculateSavings()`, `computeNpv()`, `computeIrr()`, `breakEvenMonths()` | Financial metrics: effective cost, NPV, IRR, interest saved, break-even | `metrics-engine.test.ts` |
| `scenario-engine.ts` | `executeStrategy()`, `compareScenarios()` | Apply strategy (fixed-annual, bonus, threshold, lump-after-years) to generate alternative schedules | — |
| `recommendation-engine.ts` | `buildRecommendation()` | Early-repayment recommendation (net savings, break-even) — split out of `scenario-engine.ts` | — |
| `investment-engine.ts` | `compareRepayVsInvest()` | Repay-vs-invest analysis with tax & inflation | — |
| `chart-engine.ts` | `aggregateYearlyInterest()`, `aggregateMonthlyCashFlow()`, `decayingPrincipal()` | Bin schedule rows into Recharts-compatible data | — |
| `index.ts` | All above | **PUBLIC BARREL EXPORT** — UI imports only from here | — |

**Total Tests:** loan-engine + savings-engine + io + store combined = 158 passing (`npx vitest run`).

### Engine: Savings/House-Purchase Library (`src/lib/savings-engine/`) — PRD §23–28

**Principle:** Same purity rules as `loan-engine/` (zero React/Next.js imports). A **sibling**
library, not a layer on top of the loan engine — see "Dependency Direction" in
`system-architecture.md`. Money convention (decimal strings), ISO dates, and
`parseDate`-throws semantics are all reused from `loan-engine` leaf modules.

| File | Exports | Purpose | Tests |
|------|---------|---------|-------|
| `types.ts` | `SavingsAccount`, `EarlyWithdrawalRule`, `CashRequirement`, `WithdrawalPlan`, `StrategyComparison`, `HousePlanInputs`, `HousePurchasePlan`, `CashFlowRow`, etc. | All §23–28 domain types. No tax fields (F11 — deleted per PRD). | — |
| `term-deposit-engine.ts` | `simpleInterest()`, `accruedInterest()`, `fullTermDays()`, `maturityValue()`, `daysBetween()` | **Actual/365 SIMPLE interest** accrual (never compounds) — see code-standards.md | `term-deposit-engine.test.ts` |
| `early-withdrawal-engine.ts` | `computeEarlyWithdrawal()` | Withdrawal cost by rule kind (lose-all-interest, demand-interest, fixed-penalty, custom); auto-renew past-maturity renewal-cost warning (F7) | `early-withdrawal-engine.test.ts` |
| `withdrawal-descriptor.ts` | shared line-builder | Per-account withdrawal-line shape reused by the optimizer & requirement planner (DRY) | — |
| `withdrawal-optimizer.ts` | `optimizeWithdrawals()`, `compareWithdrawalStrategies()` | §25 optimal single-requirement plan; §26 compares 4 strategies (earliest-maturity, lowest-rate, highest-penalty-last, optimal) and recommends one | `withdrawal-optimizer.test.ts` |
| `cash-requirement-engine.ts` | `planCashRequirements()` | §24 — plans withdrawals across ALL cash requirements together (not just the down payment) | `cash-requirement-engine.test.ts` |
| `financial-impact.ts` | `computeFinancialImpact()` | §27 — down-payment funding gap, resulting loan amount, projected payment/interest, net worth | `financial-impact.test.ts` |
| `house-purchase-cashflow.ts` | cash-flow projection helper | Monthly cash-flow + net-worth rows (split out of `house-purchase-engine.ts` for file-size) | — |
| `house-purchase-engine.ts` | `planHousePurchase()` | §28 orchestrator: withdrawal plan + mortgage schedule + monthly cash-flow/net-worth + recommended actions + feasibility | `house-purchase-engine.test.ts` |
| `index.ts` | All above | **PUBLIC BARREL EXPORT** — UI/store imports only from here | — |

### IO: Import/Export (`src/lib/io/`)

| File | Exports | Purpose |
|------|---------|---------|
| `json-state.ts` | `exportStateJson()`, `parseStateJson()`, `ImportError` | Full-state JSON export/import (all slices incl. savings/house). Import is domain- and bounds-validated (F10) — rejects out-of-range amounts/dates/counts, never silently coerces. Legacy v1/v2-era files still import, defaulted (F3). |
| `csv-export.ts` | `toCsv()` (shared, exported for reuse), `scheduleToCsv()`, `scenariosToCsv()`, `chartsToCsv()` | Loan schedule/scenarios/charts → CSV. `toCsv`'s escaper applies an **OWASP CSV-injection guard** (F10): any cell starting with `= + - @` or TAB/CR is prefixed with `'` before quote/comma escaping — except strictly-numeric cells (pattern `^-?\d+(\.\d+)?$`) which cannot be formulas, so negative amounts that are purely numeric are exempt from the guard. Non-numeric cells (names, notes, labels) retain the uniform guard. |
| `savings-csv-export.ts` | `savingsAccountsToCsv()`, `withdrawalPlanToCsv()`, `strategyComparisonToCsv()`, `housePlanCashflowToCsv()` | §23–28 exports, reusing the same hardened `toCsv` (DRY, single escaper) |
| `download.ts` | `downloadCsv()`, `downloadJson()`, `readFileText()` | Client-side file download / file read |
| `index.ts` | All above | Barrel export |

### State (`src/store/`)

| File | Exports | Purpose |
|------|---------|---------|
| `use-loan-store.ts` | `useLoanStore` | Zustand store: single source of truth for ALL inputs (loan config, extras, scenarios, investment params, savings accounts, cash requirements, house plan). Persists to LocalStorage key `fdp-state-v1` at `version: 3` (key never renamed — only the version bumps, F3). |
| `use-derived.ts` | `useDerivedLoan`, `useHydrated` | Hook that reads loan inputs, calls loan-engine (via useMemo), returns fresh schedules/metrics/recommendations. |
| `use-derived-savings.ts` | `useDerivedSavings` | §23–27 hook: portfolio totals, multi-requirement plan, optimizer/strategy/impact for the bound down-payment requirement. Every engine call wrapped in try/catch → `DerivedSavingsError` (F5) so one malformed record never crashes the Savings tab render. |
| `use-derived-house-plan.ts` | `useDerivedHousePlan` | §28 hook: full `planHousePurchase()` result, same try/catch → `DerivedHousePlanError` pattern (F5) for the House tab. |
| `normalize-persisted-state.ts` | `normalizePersistedState()` | Runs on every rehydrate/migrate (F4): coerces an invalid `config.startDate`/`housePlan.purchaseDate` to today/default, DROPS individual bad records in `extras`/`savingsAccounts`/`cashRequirements` rather than failing the whole load. |
| `default-loan.ts` | `DEFAULT_CONFIG`, `DEFAULT_INVESTMENT`, `DEFAULT_HOUSE_PLAN` | Hardcoded defaults for reset/legacy-migration fill-in. |

### UI Components (`src/components/`)

#### Config Forms
- **`config/loan-config-form.tsx`** — Amount, start date, term years, repayment method, currency
- **`config/interest-config-form.tsx`** — Fixed vs floating; fixed rate, fixed months, margin, base-rate timeline CRUD
- **`config/penalty-config-form.tsx`** — Penalty type & rules by loan year

#### Dashboard
- **`dashboard/summary-cards.tsx`** — KPI cards (original total interest, optimized total interest, interest saved, net savings, months reduced, penalty paid)

#### Schedule
- **`schedule/schedule-table.tsx`** — Paginated table: month, date, principal, interest, payment, extra, penalty; highlights for rate changes & completion

#### Charts
- **`charts/remaining-principal-chart.tsx`** — LineChart: original vs optimized principal decay
- **`charts/interest-yearly-chart.tsx`** — BarChart: interest paid per year
- **`charts/cash-flow-monthly-chart.tsx`** — BarChart: stacked (scheduled + extra + penalty) per month
- **`charts/interest-vs-principal-chart.tsx`** — AreaChart: principal/interest composition over time

#### Analysis
- **`analysis/what-if-panel.tsx`** — Instant simulation: "If I repay Xm today?" with quick buttons (50M, 100M, 500M)
- **`analysis/break-even-view.tsx`** — Penalty paid, monthly interest saved, break-even months
- **`analysis/recommendation-card.tsx`** — Auto-recommendation: "Repay early" or "NOT recommended" with reasoning
- **`analysis/investment-comparison.tsx`** — Repay vs Invest table + recommendation

#### Repayments
- **`repayments/early-repayment-manager.tsx`** — Add/edit/delete early repayments (date, amount, note)

#### Scenarios
- **`scenarios/scenario-manager.tsx`** — CRUD scenarios
- **`scenarios/scenario-comparison-table.tsx`** — Side-by-side: original, scenario A, scenario B, etc.
- **`scenarios/strategy-editor.tsx`** — Configure strategy (none, fixed-annual, bonus, threshold, lump-after-years)

#### Savings (§23–27)
- **`savings/savings-account-manager.tsx`** + **`savings-account-form.tsx`** — CRUD term-deposit accounts
- **`savings/savings-portfolio-summary.tsx`** — Total principal + accrued interest
- **`savings/savings-withdrawal-rule-fields.tsx`** — Early-withdrawal rule sub-form (kind-dependent fields)
- **`savings/savings-error-notice.tsx`** — Renders `DerivedSavingsError` inline (F5)
- **`savings/cash-requirement-manager.tsx`** + **`cash-requirement-form.tsx`** — CRUD §24 cash requirements
- **`savings/withdrawal-optimizer-panel.tsx`** — §25 optimal withdrawal plan for the bound requirement
- **`savings/strategy-comparison-table.tsx`** — §26 side-by-side strategy comparison
- **`savings/financial-impact-panel.tsx`** — §27 down-payment impact + Apply-to-loan / revert / staleness (F15d)
- **`savings/apply-to-loan-dialog.tsx`** — Confirm dialog for the §27 "Apply" write-back

#### House Purchase (§28)
- **`house/house-purchase-planner.tsx`** — Full input form: income, bonus, salary raise, investment portfolio, mortgage, horizon
- **`house/house-plan-cashflow-table.tsx`** — Monthly cash-flow + net-worth table, deficit-month highlighting
- **`house/house-plan-networth-chart.tsx`** — Net-worth projection chart
- **`house/house-plan-actions.tsx`** — Recommended-action timeline

#### IO
- **`io/import-export-bar.tsx`** — "Import JSON", "Export JSON", loan CSV exports (schedule/charts/scenarios), reset
- **`io/savings-csv-export-buttons.tsx`** — Savings/withdrawal/strategy/house-cashflow CSV exports; each button self-guards on its own derived data being non-empty (extracted from `import-export-bar.tsx` to keep it under the file-size guideline)

#### UI Primitives
- `ui/button.tsx`, `ui/card.tsx`, `ui/input.tsx`, `ui/select.tsx`, `ui/tabs.tsx`, `ui/table.tsx`, `ui/dialog.tsx`, `ui/label.tsx`, `ui/badge.tsx`, `ui/section-label.tsx` — shadcn/ui + one local primitive

### App Layer (`src/app/`)

- **`app/layout.tsx`** — Root HTML, CSS imports (globals.css), fonts
- **`app/page.tsx`** — Main page: tabbed layout (Tổng quan/Dashboard, Cấu hình/Config, Trả nợ trước hạn/Repayments,
  Lịch trả nợ/Schedule, Biểu đồ/Charts, Kịch bản/Scenarios, Phân tích/Analysis, **Tiết kiệm/Savings**, **Mua nhà/House**)

## Key Files by Function

### Where to add new banking rules
1. **Fixed/floating rates:** `src/lib/loan-engine/interest-engine.ts` — add `getRateForDate()` logic
2. **Penalty calculation:** `src/lib/loan-engine/penalty-engine.ts` — add `computePenalty()` modes
3. **Recalc strategy:** `src/lib/loan-engine/loan-engine.ts` — add recalc mode in `generateSchedule()`

### Where to add new UI features
1. **New chart:** Add to `src/lib/loan-engine/chart-engine.ts` (aggregation) + `src/components/charts/` (component)
2. **New metric:** Add to `src/lib/loan-engine/metrics-engine.ts`, expose via `use-derived.ts`
3. **New form field:** Add type to `src/lib/loan-engine/types.ts`, form to `src/components/config/`, update store setters in `use-loan-store.ts`

### Where to add new scenarios
1. **New strategy type:** Add to `types.ts` (`StrategyType` union)
2. **Strategy executor:** Add case to `executeStrategy()` in `scenario-engine.ts`
3. **UI editor:** Update `strategy-editor.tsx` to show strategy-specific inputs

### Where to extend for features (PRD §22)

| Feature | Files to Touch |
|---------|----------------|
| Multiple loans | Wrap all engine calls in loop; store array in Zustand; UI lists all loans |
| Refinancing | Add `refinance-engine.ts`; call before/after comparison |
| Weekly/bi-weekly repay | Modify `date.ts` period logic; adjust interest-engine monthly → weekly |
| Bank-specific rules | Parameterize `penalty-engine.ts` & `interest-engine.ts` per bank |
| Cloud sync | Replace `localStorage` in `use-loan-store.ts` with API calls |
| Mobile (React Native) | Reuse entire `src/lib/loan-engine/` + `src/store/use-derived.ts`; rebuild `src/components/` in React Native |
| PWA | Add service worker config in `next.config.mjs` |
| AI recommendations | Add `ai-engine.ts`; consume schedule/metrics/recommendation outputs |

## Dependencies

### Production
- **next** 14.2.35 — App Router, static export
- **react** 18.3.1 — UI library
- **typescript** 5.6.3 — Type safety
- **zustand** 4.5.5 — State management
- **decimal.js** 10.4.3 — Precise money math
- **recharts** 2.13.0 — Charts
- **date-fns** 3.6.0 — Date utilities
- **tailwindcss** 3.4.14 — CSS utility-first
- **@radix-ui/** — Accessible UI primitives (dialog, select, tabs, label, slot)
- **lucide-react** 0.454.0 — Icons
- **clsx** 2.1.1, **tailwind-merge** 2.5.4 — CSS utilities

### Dev
- **vitest** 2.1.3 — Test runner
- **@vitejs/plugin-react** 4.3.2 — React plugin
- **autoprefixer** 10.4.20 — PostCSS plugin
- **eslint**, **eslint-config-next** — Linting
- **@types/node**, **@types/react**, **@types/react-dom** — Type definitions

## Test Coverage

**158 tests passing** (`npx vitest run`), across:
- `loan-engine/*.test.ts` — interest, penalty, loan amortization, metrics, scenario/investment, money, date
- `savings-engine/*.test.ts` — term-deposit accrual, early withdrawal, withdrawal optimizer/strategy comparison, cash-requirement planner, financial impact, house-purchase engine
- `io/json-state.test.ts` — full-state round-trip (all slices incl. savings/house), legacy v1/v2-era import compat, domain/bounds validation rejection cases, hostile-name CSV-injection guard
- `io/savings-csv-export.test.ts` — header/row shape per builder, hostile-name injection guard
- `store/normalize-persisted-state.test.ts` — malformed-date coercion/drop on rehydrate

**UI:** No snapshot tests (per plan; engine math + IO validation is the critical verification)

## Build Artifacts

- **`npm run build`** → `.next/` (static export, ~170 KB JS per page)
- **`npm run test`** → Test results (Vitest summary)
- **`npm run typecheck`** → Type validation (tsc strict mode)
- **`npm run lint`** → ESLint results

## LocalStorage Schema

Key: `fdp-state-v1` (never renamed — renaming would orphan every existing user's data;
only `version` bumps). Current `version: 3`.

```json
{
  "state": {
    "config": {
      "amount": "1500000000",
      "startDate": "2026-06-29",
      "termYears": 20,
      "repaymentMethod": "emi",
      "currency": "VND",
      "interest": { ... },
      "penalty": { ... },
      "recalcMode": "reduce-term"
    },
    "extras": [ { id, date, amount } ],
    "scenarios": [ { id, name, strategy } ],
    "activeScenarioId": null,
    "investmentParams": { expectedReturn, tax, inflation, horizonYears },
    "savingsAccounts": [
      { id, name, bank, principal, interestRate, depositDate, maturityDate,
        interestPayout, autoRenew, earlyWithdrawalRule }
    ],
    "cashRequirements": [ { id, name, amount, requiredByDate } ],
    "housePlan": {
      "purchasePrice": "2000000000", "downPayment": "400000000",
      "downPaymentRequirementId": "...",
      "preApplyLoanAmount": "...", "appliedLoanAmount": "...",
      "purchaseDate": "2026-12-01",
      "mortgage": { "termYears": 20, "interestRate": 7.5, "repaymentMethod": "equal-principal" },
      "currentCash": "150000000", "monthlyIncome": "40000000", "monthlyExpenses": "15000000",
      "emergencyFundMonths": 6, "horizonMonths": 120,
      "expectedBonus": { "amount": "...", "date": "..." },
      "salaryIncrease": { "amount": "...", "effectiveDate": "..." },
      "investmentPortfolio": { "balance": "...", "annualReturnPct": 8 }
    }
  },
  "version": 3
}
```

`version: 1` (`extras`/`scenarios`/`investmentParams` only) and `version: 2`
(adds the minimal §27 `housePlan` slice) both still hydrate cleanly — every
field added since is per-field defaulted against `DEFAULT_HOUSE_PLAN` (F3), so
no migration branch is needed for the version jump itself.

Size: ~10–100 KB per user session.

## Running Locally

```bash
# Install dependencies
npm install

# Dev server
npm run dev        # http://localhost:4000 (port pinned: LocalStorage is per-origin,
                   # so a drifting dev port would hide previously saved data)

# Type check
npm run typecheck

# Tests
npm run test       # run once
npm run test:watch # watch mode

# Lint
npm run lint

# Build
npm run build

# Type strict enforcement
tsc --noEmit
```

## Next Steps for Extensions

1. **Multiple loans:** Redesign store to array of loans; wrap UI in loan selector
2. **Floating-rate improvements:** Add more base-rate adjustment frequency options
3. **Mobile:** React Native app reusing `loan-engine/` + custom UI
4. **Cloud:** Add sync endpoint; replace localStorage writes with API calls
5. **AI:** Collect anonymized data; train model on which recommendations were accepted
