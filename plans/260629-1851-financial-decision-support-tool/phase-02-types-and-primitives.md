# Phase 02 — Domain Types & Money/Date Primitives

**Priority:** Critical · **Status:** not-started · **Depends on:** 01

## Overview
The shared vocabulary for the whole app. Every engine and the store consume these types.
Establish `Decimal`-based money discipline so float drift can never enter the engine.

## Key insight
Store money as `Decimal` inside the engine; serialize to string for LocalStorage/JSON.
Never use JS `number` for currency. Dates are `Date` in-engine, ISO strings on the wire.

## Types to define (`types.ts`)
```ts
type RepaymentMethod = 'emi' | 'equal-principal';
type InterestType = 'fixed' | 'fixed-then-floating';

interface RateChange { effectiveDate: string; baseRate: number } // % p.a.
interface InterestConfig {
  type: InterestType;
  fixedRate: number;            // % p.a.
  fixedMonths?: number;         // for fixed-then-floating
  margin?: number;              // floating = baseRate + margin
  baseRateTimeline?: RateChange[];
}
type PenaltyType = 'percent-of-extra' | 'percent-of-remaining' | 'fixed-fee';
interface PenaltyRule { fromYear: number; toYear?: number; value: number } // % or fixed amount
interface PenaltyConfig { type: PenaltyType; rules: PenaltyRule[] }

interface EarlyRepayment { id: string; date: string; amount: string; note?: string }
type RecalcMode = 'reduce-term' | 'reduce-payment';

interface LoanConfig {
  amount: string; startDate: string; termYears: number;
  repaymentMethod: RepaymentMethod; currency: string;   // default 'VND'
  interest: InterestConfig; penalty: PenaltyConfig;
  recalcMode: RecalcMode;
}

interface ScheduleRow {
  month: number; paymentDate: string;
  beginningPrincipal: string; interestRate: number;
  interest: string; principal: string; scheduledPayment: string;
  extraPayment: string; penalty: string; endingPrincipal: string;
  flags?: { rateChange?: boolean; extraPayment?: boolean; completed?: boolean };
}
interface Schedule { rows: ScheduleRow[]; meta: { /* totals filled by metrics */ } }
```
(Scenario / investment / chart types added in their phases but declared here if shared.)

## Primitives
- `money.ts`: `toDec(s)`, `fromDec(d) -> string`, `add/sub/mul/div`, `roundCurrency(d)`,
  `formatCurrency(value, currency)` (Intl, VND default, switchable).
- `date.ts`: thin date-fns wrappers — `addMonths`, `isSameOrAfter`, `monthsBetween`, `formatDate`.

## Success criteria
- Types compile; no `any`. `Money` helpers covered by a couple of sanity tests (rounding).
- `formatCurrency` renders VND correctly and respects a passed-in currency code.

## Todo
- [ ] types.ts (all domain types)
- [ ] money.ts helpers
- [ ] date.ts helpers
- [ ] barrel exports in index.ts
