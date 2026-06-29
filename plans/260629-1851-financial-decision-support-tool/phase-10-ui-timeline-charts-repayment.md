# Phase 10 — UI: Schedule Timeline, Charts & Early Repayment

**Priority:** High · **Status:** not-started · **Depends on:** 07, 09

## Overview
Visual core: the interactive repayment table (§8, §12), the four charts (§13), and early
repayment CRUD (§9).

## Interactive timeline (§8, §12)
- Table with all schedule columns: month, payment date, beginning principal, rate, interest,
  principal, scheduled payment, extra payment, penalty, ending principal.
- Highlight rows: interest-rate changes, extra repayments, loan-completed (use `row.flags`).
- Virtualize/paginate for long schedules (240+ rows for a 20y loan).

## Charts (§13) — Recharts, fed by chart-engine
- Remaining principal: original vs optimized (LineChart).
- Interest paid: yearly (BarChart).
- Cash flow: monthly — scheduled + extra + penalty (stacked/grouped BarChart).
- Interest vs principal: stacked composition (stacked AreaChart/BarChart).
- Convert Decimal → number at the chart-engine boundary; tooltips use `formatCurrency`.

## Early repayment management (§9)
- List of repayments (date, amount, note) with Add / Edit / Delete (shadcn `dialog` + `table`).
- Allow multiple repayments in the same month.
- Notes free-text (e.g. "Annual Bonus", "Salary Increase").
- On change → store updates → schedule + dashboard + charts recompute live.

## Success criteria
- Timeline highlights render for rate-change/extra/completed rows.
- All four charts render and update with config/repayment changes.
- Add/edit/delete repayment reflects immediately everywhere; same-month multiples work.
- Long schedules stay responsive (virtualized or paginated).

## Todo
- [ ] schedule table + row highlighting + virtualization
- [ ] remaining-principal chart
- [ ] interest-paid yearly chart
- [ ] cash-flow monthly chart
- [ ] interest-vs-principal stacked chart
- [ ] early repayment CRUD dialog + list
