# Phase 09 — UI: Config Forms & Dashboard

**Priority:** High · **Status:** not-started · **Depends on:** 05, 08

## Overview
First usable screen. Loan configuration inputs (§4–§7) and the dashboard summary cards (§11)
with real-time recompute. UI reads engine output via store selectors — zero math in components.

## Components
- **Loan config form** (§4): amount, start date, term, repayment method (EMI default), interest type, currency (VND default, switchable).
- **Interest config** (§5): fixed rate; fixed-then-floating with `fixedMonths`, margin, and an
  editable base-rate timeline table (add/edit rows of `effectiveDate → baseRate`).
- **Penalty config** (§7): penalty type select + editable year-band rules table.
- **Recalc mode toggle** (§10): reduce-term / reduce-payment.
- **Dashboard** (§11): three card groups —
  - Original Loan: total interest, total payment, total principal, end date.
  - Optimized Loan: total interest, total payment, total penalty, end date.
  - Savings: interest saved, penalty paid, net savings, months reduced, years reduced.

## Implementation notes
- Use shadcn `card`, `input`, `select`, `table`, `tabs`. Form state → store actions.
- Real-time: on any config change, selectors recompute schedule + totals; cards update immediately.
- Validate inputs (positive amounts, term > 0, rates ≥ 0); show inline errors, never crash the engine.
- All currency via `formatCurrency` (VND default).

## Success criteria
- Changing any input updates the dashboard live.
- VND formatting correct; currency switch re-renders amounts.
- Invalid input is blocked/flagged, engine never receives NaN.

## Todo
- [ ] loan config form
- [ ] interest config (incl. base-rate timeline editor)
- [ ] penalty config editor
- [ ] recalc mode toggle
- [ ] dashboard cards (original / optimized / savings)
- [ ] input validation
