# System Architecture

## Architectural Principle

**All financial calculations are isolated from the UI layer** (PRD §21). The loan engine is a pure, framework-free financial library that can be used anywhere (web, mobile, backend, scripting). The UI never performs math.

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

### `/src/lib/io/` — Import/Export

| Module | Purpose |
|--------|---------|
| `json-state.ts` | Serialize/deserialize & validate PersistedState to/from JSON |
| `csv-export.ts` | Schedule + chart data → CSV rows |
| `download.ts` | Client-side file download helper |
| `index.ts` | Barrel export (JSON, CSV) |

### `/src/store/` — State Management

| File | Purpose |
|------|---------|
| `use-loan-store.ts` | Zustand store (inputs + persistence); single source of truth |
| `use-derived.ts` | useMemo hook that calls engine & returns computed schedules/metrics |
| `default-loan.ts` | Hardcoded DEFAULT_CONFIG, DEFAULT_INVESTMENT for reset |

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
| `io/` | ImportExportBar | JSON/CSV export, JSON import |
| `ui/` | Button, Card, Input, Select, Dialog, Tabs, Table, Label, Badge | shadcn/ui primitives |

### `/src/app/` — Next.js App Router

| File | Purpose |
|------|---------|
| `layout.tsx` | Root HTML, CSS imports, fonts |
| `page.tsx` | **Main page** — tabbed layout shell importing all components |

## Data Persistence Model

### Stored (Inputs Only)

`PersistedState` saved to `localStorage:loan-store`:
```typescript
{
  config: LoanConfig,          // loan amount, term, rates, penalties
  extras: EarlyRepayment[],    // user's early repayments
  scenarios: Scenario[],       // user's scenarios & strategies
  activeScenarioId: string,    // which scenario is being viewed
  investmentParams: InvestmentParams
}
```

### Recomputed (Never Stored)

Derived every time inputs change via `use-derived.ts`:
- Schedule (month-by-month rows + totals)
- Savings comparison (vs original loan)
- Metrics (NPV, IRR, effective cost, break-even)
- Recommendations
- Chart data aggregates

### Design Rationale

- **Inputs only:** LocalStorage stays small (~10–100 KB)
- **No cached results:** Eliminates stale-data bugs
- **Deterministic:** Same inputs always produce same results
- **Portable:** State JSON can be shared/versioned without recalc details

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
