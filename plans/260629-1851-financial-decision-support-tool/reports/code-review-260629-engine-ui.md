# Code Review — Loan Optimization & Financial Decision Planner

Date: 2026-06-29 · Reviewer: code-reviewer (adversarial) · Branch: feat/financial-decision-tool

## Scope
- Engine: `src/lib/loan-engine/*` (loan, metrics, interest, penalty, money, date, scenario, investment, chart)
- State: `src/store/*`
- IO: `src/lib/io/*`
- UI integration spot-check: `src/components/*`, `src/app/page.tsx`
- Focus order: financial correctness → integration soundness.

## Verification run
- `npx vitest run` → 50/50 pass.
- `npx tsc --noEmit` → clean (exit 0).
- All findings below reproduced with disposable tests (since removed; inputs given inline).

## Overall assessment
The engine is genuinely well-architected: Decimal discipline is consistent inside the engine, money round-trips as strings, the schedule generator handles the hard cases correctly (exact zero payoff, extra > balance, rate-spike solvency via EMI recompute, both recalc modes, equal-principal). UI does no math and reads through the store/derived layer. The defects are concentrated in (a) one mislabeled metric, and (b) import-validation depth. No silent wrong-math in the core amortization itself.

---

## CRITICAL

### C1 — `effectiveInterestCost` reports EAR but is documented/labeled as nominal
`src/lib/loan-engine/metrics-engine.ts:106` (annualization), `:110-127`.

The IRR solver annualizes via `(1 + monthlyRate)^12 - 1`. For a vanilla 9.00% p.a. nominal loan, the per-month rate is exactly `9/12 = 0.75%`, and `(1.0075)^12 - 1 = 9.3807%`. The function therefore returns **9.38%**, while its own docstring states: *"Equals the nominal rate for a vanilla loan; shifts with prepayments/penalties."* That claim is false.

Reproduction (vanilla loan, no penalty):
- Input: amount 1,000,000,000, 9% fixed, 20y EMI, no extras.
- `effectiveInterestCost(schedule, amount)` → `{ rate: 9.38, converged: true }`.
- Expected (per docstring / user mental model): `9.00`.

Impact: this is a decision-support metric. A user comparing the tool's "effective interest cost 9.38%" against the bank's quoted "9%" will conclude there is a hidden 0.38pp cost on a loan that has none. Wrong number on the exact axis users trust.

Fix options (report only): either (a) report nominal `monthlyIRR * 12 * 100` for this metric, or (b) keep the effective-annual figure but rename/relabel it unambiguously ("effective annual rate (EAR)") and correct the docstring. Note the *same* `(1+m)^12-1` annualization is reused for `irr`, `earlyRepaymentIrr` — for those, effective-annual is a defensible IRR convention, so only the EIC contract is wrong. Decide one convention and document it.

---

## HIGH

### H1 — Import validation is shallow; malformed `extras` crashes the app
`src/lib/io/json-state.ts:41-83`.

`parseStateJson` validates only top-level shape: `config.amount` is a string, and `extras`/`scenarios`/`investmentParams` are array/object. Element shape is never checked, and the comment "rejects malformed data so a bad file can never corrupt the store" overstates the guarantee.

Two concrete failures:
1. **Crash on junk extras.** Import `{config:{...valid...}, extras:[{foo:"bar"}]}` → element has `date === undefined` → `targetMonth → monthsBetween → parseDate(undefined) → parseISO(undefined)` throws `Cannot read properties of undefined (reading 'split')`. This is **not** an `ImportError`, so `import-export-bar.tsx:74-80` catches it only via the generic `else` branch *if it occurred during import* — but the parse succeeds; the throw happens later during `generateSchedule` inside the derived `useMemo` on the next render, i.e. an **uncaught render exception → white screen**. No error boundary exists (`src/app/page.tsx`).
2. **Partial config produces a silent empty schedule.** Import `{config:{amount:"1000000"}}` (missing `termYears`, `interest`, `penalty`, etc.) passes validation. `generateSchedule` then computes `totalMonths = Math.round(NaN*12) → Math.max(1,NaN) → NaN`, loop never runs → `monthCount: 0`. The whole dashboard renders zeros with no error shown.

Impact: a single hand-edited or older-version JSON file either crashes the app or silently zeroes every figure. For a tool whose persistence story is JSON import/export, this is a real robustness hole.

Fix (report only): validate each `extras`/`scenarios` element (required `date` ISO, `amount` string) and the full `config` shape (term, dates, interest.type, penalty.rules array) in `parseStateJson`, rejecting with `ImportError`. Additionally add a React error boundary around the dashboard so any future engine throw degrades gracefully instead of white-screening.

---

## MEDIUM

### M1 — Money passes through JS float at the input boundary
`src/components/repayments/early-repayment-manager.tsx:64`, `src/components/analysis/what-if-panel.tsx:42`, `src/components/config/loan-config-form.tsx:34`.

Amounts are committed via `String(Math.round(parseFloat(raw.replace(/,/g,""))))`. JS doubles are exact for integers up to 2^53 (~9.007e15), so realistic VND amounts (≤ ~9 quadrillion) survive — but this breaks the engine's otherwise-strict "money never touches `number`" rule, silently drops any fractional input, and would lose precision on extreme values. Prefer sanitizing the string (strip separators, validate digits) and storing the cleaned string directly, letting `toDec` parse it. MEDIUM because not currently exploitable in the VND-integer domain, but it is the one place float leaks into stored money.

### M2 — `monthsBetween` ignores day-of-month
`src/lib/loan-engine/date.ts:30-32` uses `differenceInCalendarMonths`, which counts calendar boundaries crossed regardless of day. `monthsBetween("2026-01-15","2026-02-14")` returns 1 even though a full month hasn't elapsed. In practice schedule payment dates are day-aligned to `startDate`'s day, so `targetMonth` stays consistent and no current bug results — but the helper is named/documented as "whole calendar months" and the semantics are surprising for callers. Confirm this matches the intended repayment-date→month mapping (it currently does for `targetMonth`'s `>=` comparison) and document the day-insensitivity.

### M3 — Store selector returns a fresh object every render
`src/components/io/import-export-bar.tsx:36-42`: `useLoanStore((s) => ({config:..., extras:...}))`. With zustand's default `Object.is` equality this allocates a new reference each store change, so the component re-renders on *every* store update (including unrelated ones). Not a correctness bug, but the idiomatic fix is per-field selectors or `useShallow`. LOW-MEDIUM perf.

---

## LOW

### L1 — IRR upper bound caps at 100%/month
`metrics-engine.ts:64` `hi = 1.0`. Cash flows whose IRR exceeds 100%/month silently return `{rate:0, converged:false}` (verified with `[-1, +1000]`). The annual equivalent cap is ~409,500%, so unreachable for real loan/prepayment flows — but the silent `rate:0` on non-convergence is indistinguishable from a genuine 0% in any caller that ignores `converged`. Check all call sites surface `converged:false` to the UI rather than rendering `0`.

### L2 — `formatCurrency` round-trips money through `Number`
`money.ts:57` `toDec(value).toNumber()` before `Intl.NumberFormat`. Display-only and unavoidable with `Intl`, so acceptable — for very large VND values display rounding is cosmetic. Noted for completeness; not a math path.

### L3 — CSV formula-injection not neutralized
`csv-export.ts:14-22` correctly quotes `" , \n` but does not prefix cells beginning with `= + - @`. Only numeric/date/label fields are exported (the user `note` is not), so not currently exploitable. If a free-text field is ever added to CSV, prefix with `'`.

### L4 — `loanYearOf` returns 0 for dates before start
`date.ts:35-37`. A pre-start date yields loan year 0 → `resolvePenaltyRate` finds no band → 0 penalty. Not reachable through normal UI (repayment dates are ≥ start) but worth a guard if external JSON can carry an early date.

---

## Correctness paths VERIFIED correct (good work)
- Exact zero payoff for EMI and equal-principal at term end; final-row `balance` forcing `scheduledPrincipal = balance` (`loan-engine.ts:104-109,112-114`). Verified `totalPrincipal - amount = 0`.
- Extra > balance: applied amount clamped via `Decimal.min(want, remaining)` (`:129`); loan finishes early, ending = 0, no negative balance. Verified (months 240→48).
- Rate-spike solvency: when interest >> EMI, EMI is recomputed on rate change so principal stays ≥ 0; no runaway balance. Verified at 70% p.a. spike.
- Floating recompute: EMI recomputed at fixed→floating boundary AND at each mid-loan base-rate step; rows correctly flagged `rateChange`. Verified (changes at month 13 and 29).
- reduce-term vs reduce-payment: reduce-term keeps EMI and shortens; reduce-payment recomputes EMI/principalStep over remaining term; equal-principal reduce-payment lands ending=0 (residual 1.2e-18, negligible). Verified.
- `targetMonth`: repayment on exact payment date → that month; one day later → next month. Off-by-one correct (`:38-43`).
- Penalty banding: first-match wins, open-ended last band (`toYear` omitted → Infinity) resolves correctly for far-future years; overlapping bands take the first listed. Verified.
- Penalty sign/types: percent-of-extra, percent-of-remaining, fixed-fee all correct; 0/negative rate → 0 (`penalty-engine.ts:38`).
- IRR sign-change handling: returns `converged:false` (not a throw) on all-negative/no-root streams. Verified.
- What-if panel is fully transient (useState + useMemo, no store write). Confirmed.
- UI does no math: no `Decimal`/`.times`/`.plus` in components; money rendered via `formatCurrency`, never `parseFloat`'d for display.

## Test coverage gaps (correctness-critical, currently untested)
- **Floating-rate EMI recompute** — interest-engine tests cover rate *resolution* but no loan-engine test asserts EMI is recomputed mid-loan and the loan still pays to exactly 0. Add one.
- **Equal-principal reduce-payment** with an extra — only EMI recalc modes are asserted (`loan-engine.test.ts:89-100`).
- **EIC nominal-vs-EAR** — `metrics-engine.test.ts:54-61` asserts only `converged` and a loose range; it does not pin the expected rate, which is exactly why C1 went unnoticed. Add an exact-value assertion once the convention is decided.
- **Rate-spike (interest > EMI)** solvency — no test guards the no-negative-balance invariant under a rate spike.
- **Import of malformed `extras` / partial config** — `json-state.test.ts` covers happy path + bad JSON + wrong array types, but not element-level junk (the H1 crash).

## Unresolved questions
1. C1: which convention does the product want for "effective interest cost" — nominal APR (matches bank quotes) or EAR (matches IRR family)? This decides the fix.
2. H1: is JSON import expected to be hand-editable / cross-version, or only round-trip the app's own exports? If the latter, severity is lower but the crash path still warrants an error boundary.
3. M2: is the day-insensitive `monthsBetween` the intended repayment-date→schedule-month rule, or should a repayment dated mid-month before its payment day map to the prior month?

**Status:** DONE_WITH_CONCERNS
**Summary:** Engine amortization math is correct and well-guarded; one CRITICAL mislabeled metric (EIC reports 9.38% EAR for a 9% nominal loan while claiming to equal nominal) and one HIGH import-robustness hole (malformed `extras` crashes render; partial config silently zeroes everything) need fixing before ship.
**Top findings (ranked):**
1. C1 — `effectiveInterestCost` returns EAR, contradicts its "equals nominal" contract (wrong decision metric).
2. H1 — shallow import validation: junk `extras` → uncaught render crash; partial `config` → silent all-zero schedule. No error boundary.
3. M1 — money input committed through `parseFloat`/`Math.round` (float leak into stored money).
4. M3 / L1 — perf (fresh-object selector) and silent IRR non-convergence (`rate:0`) at call sites.
5. Coverage gaps: floating recompute, EP reduce-payment, exact EIC value, malformed-import.
