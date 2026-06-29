# Phase 08 — State Management & LocalStorage Persistence

**Priority:** High · **Status:** not-started · **Depends on:** 02 (parallelizable with engine phases)

## Overview
Zustand store holding loan config, early repayments, and scenarios; persisted to LocalStorage.
The store is the single source of truth the UI reads/writes; it calls the engine to derive views.

## Key insight
Persist only **inputs** (config, extras, scenarios, investment params) — never derived schedules.
Schedules are recomputed from inputs via `useMemo`/selectors. This keeps storage small and avoids
stale-cache bugs. Serialize Decimal/Date as strings (already the wire format from phase 02 types).

## Store shape
```ts
interface AppState {
  config: LoanConfig;
  extras: EarlyRepayment[];
  scenarios: Scenario[];
  activeScenarioId: string | null;
  investmentParams: InvestmentParams;
  // actions
  setConfig, updateInterest, updatePenalty,
  addExtra, editExtra, removeExtra,
  addScenario, updateScenario, removeScenario, setActiveScenario,
  setInvestmentParams,
  importState(json), resetState(),
}
```

## Persistence
- Use `zustand/middleware` `persist` with `localStorage`, a versioned key (`fdp-state-v1`).
- Add a `migrate` stub for future schema versions.
- Guard SSR: persistence only on client (App Router — components are `"use client"`; use `skipHydration` if needed).

## Derived selectors (not stored)
- `selectSchedule(state)` → `generateSchedule(config, extras)`.
- `selectBaseline(state)` → `generateBaseline(config)`.
- `selectTotals`, `selectSavings`, etc. Memoize to avoid recompute on every render.

## Success criteria
- Edits persist across reload; reset clears storage.
- No derived data in LocalStorage; payload stays small.
- No hydration mismatch warnings.

## Todo
- [ ] zustand store + actions
- [ ] persist middleware (versioned key + migrate stub)
- [ ] derived selectors with memoization
- [ ] SSR/hydration guard
