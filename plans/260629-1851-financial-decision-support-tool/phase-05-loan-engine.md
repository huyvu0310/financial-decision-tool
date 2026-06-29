# Phase 05 — Loan Engine (Amortization & Recalculation)

**Priority:** Critical · **Status:** not-started · **Depends on:** 03, 04

## Overview
The heart of the app. Generate the full repayment schedule (PRD §8) for both repayment methods,
apply early repayments with penalties, and support both recalculation modes (PRD §6, §10).

## Key insight — the month loop
Iterate month by month from `startDate`. Each month:
1. `rate = getRateForDate(...)`; `mRate = monthlyRate(rate)`.
2. `interest = beginningPrincipal * mRate`.
3. Compute `scheduledPayment` & `principal` per method (below).
4. Apply any early repayments dated in this month → `extraPayment`, compute `penalty` (penalty-engine).
5. `endingPrincipal = beginningPrincipal - principal - extraPayment` (floored at 0).
6. On a rate change OR after an extra payment → **recalculate** forward per `recalcMode`.
7. Stop when principal hits 0 (loan completed) or term ends.

### EMI
`EMI = P·r·(1+r)^n / ((1+r)^n − 1)` where P=current balance, r=current monthly rate, n=remaining months.
Recompute EMI whenever rate changes (floating) or after an extra payment in `reduce-payment` mode.
`principal = EMI − interest`.

### Equal Principal
`principal = originalPrincipal / totalMonths` (constant). `payment = principal + interest` (decreases).
Extra payments shorten the tail; rate changes only change interest, not the principal step.

## Recalculation modes (after extra payment)
- **reduce-term:** keep EMI fixed → fewer remaining months (loan finishes earlier).
- **reduce-payment:** keep remaining term fixed → recompute smaller EMI on reduced balance.
(For Equal Principal, "reduce-term" is the natural outcome; "reduce-payment" recomputes the
principal step over remaining months.)

## API
```ts
generateSchedule(config: LoanConfig, extras: EarlyRepayment[]): Schedule
// also export a no-extras "baseline" helper:
generateBaseline(config: LoanConfig): Schedule   // for original-vs-optimized comparison
```

## Edge cases
- Multiple repayments in the same month → sum them (PRD §9 allows it); penalty per repayment.
- Extra payment ≥ remaining principal → final partial month, loan closes, no negative balance.
- Last scheduled month rounding → adjust final principal so endingPrincipal == 0 exactly.
- Rate change AND extra payment same month → apply rate first, then extra, then recalc.

## Success criteria
- Hand-checked amortization for a known loan (e.g. 1B VND, 6.8%, 20y EMI) matches a reference table within rounding.
- Equal Principal: payment strictly decreases; principal constant.
- Extra payment in reduce-term shortens schedule; in reduce-payment lowers EMI, same end date.
- No negative balances; final endingPrincipal exactly 0.

## Todo
- [ ] EMI formula (Decimal, recompute on rate/extra)
- [ ] Equal Principal generation
- [ ] early-repayment application + penalty hook
- [ ] reduce-term recalculation
- [ ] reduce-payment recalculation
- [ ] generateBaseline (no extras)
- [ ] unit tests vs reference amortization
