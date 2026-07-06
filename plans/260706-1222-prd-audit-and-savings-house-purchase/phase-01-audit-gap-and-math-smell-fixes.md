# Phase 1 — §1–22 Gap & Math-Smell Fixes

## Context Links
- Audit: `reports/scout-260706-1413-prd-1-22-audit.md`
- Red team: `reports/red-team-260706-1432-consolidated-findings.md` (F4 Critical, F13 Medium)
- PRD §11, §17, §18, §19, §20; math discipline PRD §3, §21
- Overview: `plan.md`

## Overview
- **Priority:** P1 (correctness before new features)
- **Status:** completed
- **Description:** Close the 5 PARTIAL gaps + resolve/document the 6 math smells
  in the existing loan engine and its UI, AND make `parseDate`-throws safe with a
  full date-safety layer (F4). No new library. Independent of P2–P6.

## Red-team deltas folded in
- **F4 (Critical):** the original "import validation already guards user data" premise
  was FALSE — `json-state.ts` checks `isStr` only, Zustand rehydrate bypasses
  validation, and no error boundary exists. `parseDate` throwing alone = white-screen
  crash loop. This phase now adds ISO-validity validation, rehydrate coerce-or-drop,
  an error boundary, and lenient display formatters (steps 4a–4d).
- **F13 (Medium):** §18 inflation is a PRESENTATION-LAYER real-terms display only — no
  engine comparison change, no fixture churn (step 3 rewritten).

## Key Insights
- All engine functions already exist for the un-surfaced metrics (§19) — this is
  mostly UI wiring + a few targeted math corrections, not rewrites.
- Two true math bugs: fixed-fee penalty multiplies per repayment within a month,
  and fixed-annual strategy ignores the chosen month-of-year.
- `inflation` and `parseDate` fallback are decisions, resolved in `plan.md`.
- Smell #2 (net-worth framing) is a verify-and-document task, NOT a rewrite.

## Requirements
Functional:
1. §11 — display `yearsReduced` in the Savings card.
2. §17 — recommendation emits the specific "break-even exceeds remaining penalty
   period" reason when applicable.
3. §18 — `inflation` actually discounts both sides of repay-vs-invest to real terms.
4. §19 — Advanced Metrics card surfaces effectiveInterestCost, returnOnEarlyRepayment,
   NPV, IRR (incl. earlyRepaymentIrr).
5. §20 — Scenarios CSV export button + builder.
6. Math bugs: fixed-fee penalty charged once per month; fixed-annual honors `month`.
7. `parseDate` throws on invalid ISO.

Non-functional: keep each file < 200 lines; all engine math changes covered by tests;
typecheck/lint/test green.

## Architecture
Data flow unchanged (store inputs → engine → derived hooks → UI). Changes are
localized to: penalty loop in `loan-engine.ts`, `buildRepayments` in
`scenario-engine.ts`, `compareRepayVsInvest` in `investment-engine.ts`, `parseDate`
in `date.ts`, recommendation logic in `scenario-engine.ts`, a new CSV builder in
`csv-export.ts`, and three UI touch-ups.

## Related Code Files
**Modify (engine):**
- `src/lib/loan-engine/loan-engine.ts` — fixed-fee penalty once per month
- `src/lib/loan-engine/scenario-engine.ts` — fixed-annual `month`; §17 reason
- `src/lib/loan-engine/date.ts` — parseDate throws (4a); lenient formatDate/formatMonthYear (4d)
- `src/lib/loan-engine/money.ts` — add `toRealValue` display helper (step 3)
- `src/lib/loan-engine/penalty-engine.ts` — (optional) doc comment on per-event vs per-month
- `src/lib/io/json-state.ts` — `isIsoDate` + ISO validation in validators (4b)
- `src/lib/io/csv-export.ts` — add `scenariosToCsv`
- `src/store/use-loan-store.ts` — `normalizePersistedDates` in migrate + onRehydrateStorage; `hydrationNotice` flag (4c)

**Modify (UI):**
- `src/components/dashboard/summary-cards.tsx` — render yearsReduced
- `src/components/analysis/investment-comparison.tsx` — real-terms display + inflation label (step 3)
- `src/components/io/import-export-bar.tsx` — Scenarios CSV button
- (surface `hydrationNotice` — small banner, e.g. in `page.tsx` header)

**Create:**
- `src/app/error.tsx` — App Router error boundary + reset-state button (4d)
- `src/components/analysis/advanced-metrics-card.tsx` (< 120 lines) — §19 metrics
- expose metrics via `src/store/use-derived.ts` (extend DerivedLoan)

**Note (NOT modified here):** `investment-engine.ts` comparison logic is intentionally
UNCHANGED (F13 — inflation is display-only).

**Modify (tests):**
- `src/lib/loan-engine/loan-engine.test.ts` — penalty-once-per-month case
- `src/lib/loan-engine/scenario-investment.test.ts` — fixed-annual month; inflation; §17 reason
- `src/lib/loan-engine/date.test.ts` (create) — parseDate throw
- `src/lib/io/csv-export` test (extend existing io test) — scenariosToCsv

## Implementation Steps
1. **Fixed-fee penalty once per month (smell #1).** In `loan-engine.ts` the loop
   at lines 127–136 calls `computePenalty` per extra. For `fixed-fee`, the flat fee
   must apply once per month regardless of how many extras land that month. Fix:
   after the loop, if `penalty.type === "fixed-fee"` and `extraApplied.gt(0)`,
   compute the fee once (using the resolved band for `loanYear`) instead of summing
   per-extra. Simplest KISS: track `extraApplied` first, then compute penalty once:
   for percent types keep per-extra accumulation (correct); for fixed-fee call
   `computePenalty` a single time with the aggregate `extraApplied`. Refactor the
   block so penalty is computed after aggregating this month's applied amount.
2. **Fixed-annual honors `month` (smell #4).** In `scenario-engine.ts`
   `buildRepayments` fixed-annual branch (lines 55–67), the repayment date is
   `addMonthsISO(startDate, year*12)`. Change to place the payment in the chosen
   `strategy.month` (1–12) of each loan year. Compute month offset =
   `(year-1)*12 + monthOffsetWithinYear` where `monthOffsetWithinYear` derives from
   `strategy.month` relative to the loan's start month; if `strategy.month` is
   undefined, preserve current behavior (year*12). Guard: offset ≤ totalMonths.
3. **Inflation = presentation-layer real-terms ONLY (§18, F13).** Do NOT change
   `compareRepayVsInvest` comparison logic — a symmetric divisor on both net-worth
   figures cannot flip the ranking, so the previous "discount both sides" plan was a
   no-op that only churned fixtures. Instead: in the UI (`investment-comparison.tsx`)
   compute a display-only real value `real = nominal / (1 + inflation/100)^horizonYears`
   for the shown net-worth figures, and add a label: "Lạm phát chỉ điều chỉnh giá trị
   thực hiển thị; không thay đổi khuyến nghị." No engine math change, no fixture churn.
   Per-side asymmetric modeling stays OUT (documented in plan.md). Optionally add a
   pure `toRealValue(nominal, inflationPct, years)` helper to `money.ts` for the UI to
   call (keeps "no math in components").
4. **parseDate throws + full date-safety layer (smell #6, F4 Critical).** This is
   only safe as a bundle — do ALL four:
   - **4a.** In `date.ts` change the invalid branch of `parseDate` from
     `return new Date()` to `throw new Error(\`Invalid ISO date: ${iso}\`)`. Add
     `date.test.ts` asserting throw on `"not-a-date"` / `""` and correct parse on
     `"2026-06-29"`.
   - **4b. ISO-validity in every import validator.** In `json-state.ts` add an
     `isIsoDate(v): boolean` = `isStr(v) && isValid(parseISO(v))`; use it in
     `validateConfig` (startDate), `validateExtras` (date), and (once P4 lands) the
     new-slice validators. Replace bare `isStr` date checks. Reject with `ImportError`.
   - **4c. Coerce-or-drop persisted dates on rehydrate/migrate.** In
     `use-loan-store.ts` add a `normalizePersistedDates(state)` run inside `migrate`
     AND `onRehydrateStorage`: for each date field, if `!isValid(parseISO(x))` either
     coerce to today (`toISODate(new Date())`) or drop the offending record (drop
     extras with bad dates); set a transient `hydrationNotice` flag the UI surfaces
     ("Some saved dates were invalid and reset"). This stops legacy/imported bad data
     from crashing on load.
   - **4d. Error boundary + reset path.** Create `src/app/error.tsx` (Next.js App
     Router error boundary) rendering a friendly message + a "Reset app state" button
     that clears `localStorage['fdp-state-v1']` and reloads. Keep display formatters
     (`formatDate`, `formatMonthYear`) LENIENT: wrap in try/catch, return "—" on
     invalid so a single bad value degrades one cell, not the whole render.
5. **§17 break-even vs remaining penalty period.** In `scenario-engine.ts`
   `recommendEarlyRepayment`, resolve the last penalty-bearing loan year from
   `config.penalty.rules` (highest `toYear` with value > 0, or Infinity band).
   Pass `config` into the function (extend signature; update `use-derived.ts` caller
   and any test). Compute `remainingPenaltyMonths` from the first extra's date to the
   end of the penalty period. If `be.months !== null && be.months > remainingPenaltyMonths`,
   set `recommended=false` and add reason "Điểm hòa vốn vượt quá thời gian còn lại
   của kỳ phạt" (break-even exceeds remaining penalty period). Keep existing
   positive/negative branches.
6. **§19 Advanced Metrics.** Extend `DerivedLoan` in `use-derived.ts` to compute:
   `effectiveInterestCost(optimized, config.amount)`, `earlyRepaymentIrr(baseline,
   optimized)`, `returnOnEarlyRepayment(savings.interestSaved, optimized.totals.totalExtra)`,
   and an `npv` of the optimized cash-flow at the investment discount rate. Create
   `advanced-metrics-card.tsx` reading these; render rate %, ratio, and NPV with
   `converged` guards (show "—" when not converged / cost ≤ 0). Add `<AdvancedMetricsCard/>`
   to the Analysis tab in `src/app/page.tsx` after `<InvestmentComparison/>`.
7. **§20 Scenarios CSV.** Add `scenariosToCsv(results: ScenarioResult[])` to
   `csv-export.ts` (columns: Name, Total Interest, Total Payment, Total Penalty,
   Interest Saved, Net Savings, Months Reduced). Wire a "Export Scenarios CSV"
   button in `import-export-bar.tsx` calling `compareScenarios` from derived state.
8. **§11 Years Reduced.** In `summary-cards.tsx` add `yearsReduced` to the Savings
   StatCard (e.g. "Rút ngắn: {monthsReduced} tháng ({yearsReduced} năm)").
9. **Smell #2 verify-and-document.** Add a code comment block in `investment-engine.ts`
   confirming the net-worth base-cancellation assumption is intentional and matches
   PRD §18's relative-comparison intent. No math change. Note in the phase report.
10. **Smells #3 (monthlyInterestSaved snapshot) & #5 (IRR bracket step).** Add
    one-line doc comments flagging these as known display-only limitations. No code change.
11. Run `npm run typecheck && npm run lint && npm run test`; fix failures.

## Todo List
- [x] Fixed-fee penalty once per month + test
- [x] Fixed-annual honors `month` + test
- [x] Inflation real-terms DISPLAY-ONLY + label (no engine/fixture change) — F13
- [x] 4a: parseDate throws + `date.test.ts`
- [x] 4b: `isIsoDate` + ISO validity in all import validators — F4
- [x] 4c: normalizePersistedDates in migrate + onRehydrateStorage + hydrationNotice — F4
- [x] 4d: `src/app/error.tsx` reset boundary + lenient display formatters — F4
- [x] §17 break-even-vs-penalty-period reason + test
- [x] §19 advanced-metrics-card + derived wiring + page mount
- [x] §20 scenariosToCsv + toolbar button + test
- [x] §11 yearsReduced in Savings card
- [x] Smell #2 verify + document; #3/#5 doc comments
- [x] typecheck / lint / test green

## Success Criteria
- New tests for penalty-once-per-month, fixed-annual month, §17 reason, parseDate
  throw, and `isIsoDate` validation all pass.
- Importing a JSON with an invalid date is REJECTED with a clear message; a
  localStorage blob with a bad date rehydrates via coerce-or-drop and shows the
  hydration notice instead of white-screening; `error.tsx` reset clears state.
- Inflation slider changes the displayed real net-worth figures but NOT the
  recommendation (F13); label present.
- Dashboard shows years reduced; Analysis tab shows Advanced Metrics + Scenarios CSV
  exports a valid file; recommendation produces the §17 negative reason on a crafted
  high-penalty/late-repayment config.
- No regressions in existing 62-case suite.

## Risk Assessment
| Risk | L×I | Mitigation |
|------|-----|-----------|
| §17 signature change breaks callers | M×M | Update `use-derived.ts` + tests in same commit; typecheck catches misses |
| parseDate throw crashes on legacy/imported bad dates (F4) | H×H | Bundle 4a–4d: ISO validation in validators + rehydrate coerce-or-drop + error boundary + lenient formatters. NOT shippable without all four |
| Inflation display divisor confuses users into thinking it changes advice | L×L | Explicit UI label; recommendation logic untouched |

## Security Considerations
LocalStorage-only app; no secrets. parseDate fail-fast + the 4a–4d date-safety layer
turns malformed persisted/imported data from a crash-loop DoS into a recoverable,
user-visible reset — this is the security-relevant change of the phase.

## Next Steps
Independent — unblocks nothing but improves baseline correctness. Can merge before
or in parallel with P2. Docs impact: minor (note §17/§18/§19 behavior in P6 docs).
