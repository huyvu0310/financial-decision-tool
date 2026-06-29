# Phase 03 — Interest Engine

**Priority:** Critical · **Status:** not-started · **Depends on:** 02

## Overview
Resolve the effective annual interest rate active on any given payment date, supporting
fixed, fixed-then-floating, and a user-editable base-rate timeline (PRD §5).

## Key insight
The loan engine asks "what rate applies in month N (date D)?" once per row. Keep this engine
stateless: `getRateForDate(config, date, loanStartDate) -> number (% p.a.)`. The base-rate
timeline is a step function — for a date, pick the latest `effectiveDate <= date`.

## Requirements
- **Fixed:** always `fixedRate`.
- **Fixed-then-floating:** months `1..fixedMonths` → `fixedRate`; after → `resolveBase(date) + margin`.
- **Base rate timeline:** ordered `RateChange[]`; resolve via last entry whose `effectiveDate <= date`.
  If date precedes the first entry, fall back to the earliest entry (document this).
- Pure, deterministic. No mutation of input.

## API
```ts
getRateForDate(interest: InterestConfig, paymentDate: Date, startDate: Date): number
monthlyRate(annualPercent: number): Decimal   // annual% / 100 / 12
```

## Edge cases
- `fixedMonths` undefined while type is fixed-then-floating → treat as 0 (all floating).
- Empty base-rate timeline → margin only (or 0 base); surface as validation upstream, but don't crash.
- Rate change effective mid-month → applies to payments dated on/after effectiveDate.

## Success criteria
- Unit tests: fixed returns constant; fixed-then-floating switches at the right month; timeline
  step-function picks correct rate across boundaries.

## Todo
- [ ] getRateForDate (all three modes)
- [ ] monthlyRate helper (Decimal)
- [ ] unit tests for boundary months
