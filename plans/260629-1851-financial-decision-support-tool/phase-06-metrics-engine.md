# Phase 06 — Metrics Engine (NPV, IRR, Savings, Break-even)

**Priority:** Critical · **Status:** not-started · **Depends on:** 05

## Overview
Derive all decision metrics from schedules (PRD §11, §15, §16, §19). This is what turns a
calculator into a decision-support tool.

## Metrics
- **Schedule totals:** total interest, total payment, total principal, total penalty, loan end date.
- **Savings (baseline vs optimized):** interest saved = baseInterest − optInterest;
  net savings = interest saved − total penalty; months reduced; years reduced.
- **Return on early repayment** (§19): `interestSaved / extraPayment`.
- **Effective interest cost** (§19): actual borrowing cost % after prepayments — solve the rate
  that equates disbursed principal to the actual cash-flow stream (an IRR on the loan itself).
- **NPV** (§19): discount all future net cash flows to today at a user discount rate.
  `NPV = Σ cashFlow_t / (1+rMonthly)^t`.
- **IRR** (§19): treat early repayment as an investment — outflow = extra payment + penalty,
  inflows = stream of monthly interest saved (+ freed cash after early payoff). Solve `NPV(rate)=0`.
- **Break-even** (§16): months until cumulative interest saved ≥ penalty paid. Report the crossover
  month; also the simple estimate `penaltyPaid / monthlyInterestSaved`.

## Solver design (IRR / effective cost)
- Bisection on annual rate in `[-0.99, 5.0]` to bracket a sign change, then a few Newton steps to refine.
- Cap iterations (e.g. 100); return `{ rate, converged: boolean }`. Never throw on non-convergence —
  the UI shows "n/a" if `!converged`.

## API
```ts
computeTotals(schedule: Schedule): Totals
computeSavings(baseline: Schedule, optimized: Schedule): Savings
npv(cashFlows: Decimal[], annualDiscountRate: number): Decimal
irr(cashFlows: Decimal[]): { rate: number; converged: boolean }
breakEven(baseline: Schedule, optimized: Schedule): { months: number | null; penaltyPaid: Decimal; monthlyInterestSaved: Decimal }
returnOnEarlyRepayment(interestSaved: Decimal, extraPayment: Decimal): Decimal
```

## Edge cases
- Zero extra payment → savings all 0, break-even null (avoid div-by-zero).
- IRR with no sign change → `converged:false`.
- Cash-flow sign convention documented in code (outflows negative, inflows positive).

## Success criteria
- NPV/IRR validated against known textbook examples (e.g. IRR of a simple stream matches Excel within 0.1%).
- Break-even crossover month matches cumulative-sum hand check.

## Todo
- [ ] computeTotals / computeSavings
- [ ] npv
- [ ] irr (bisection+Newton, converged flag)
- [ ] effective interest cost (IRR on loan stream)
- [ ] breakEven + returnOnEarlyRepayment
- [ ] unit tests vs reference values
