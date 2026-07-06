# Loan Optimization & Financial Decision Planner — Full Frontend Build Complete

**Date**: 2026-06-29 19:45
**Severity**: Medium
**Component**: loan-engine, UI (all features), state management, import/export
**Status**: Resolved (code review concerns addressed, all tests passing)

## What Happened

Built a complete Next.js 14.2 + React 18.3 frontend-only loan decision planner from PRD to shipping code in a single 12-phase plan. Stack: TypeScript strict, Tailwind 3.4, shadcn/ui, Zustand 4.5 with localStorage persist, Recharts 2.13 for charting, Decimal.js for fixed-point math, date-fns for dates. Zero backend.

Executed architecture decision (PRD §21) cleanly: **ALL financial math isolated in `src/lib/loan-engine/` as pure, framework-free functions**. UI does zero calculations—reads engine output via `useDerived` hook. State persists only INPUTS; schedules and metrics recomputed on demand. Engine covers interest (fixed/floating/base-rate timeline steps), penalties (3 types × year bands), amortization (EMI + equal-principal, floating-rate EMI recompute, reduce-term/payment recalc, early repayment), metrics (NPV, IRR via bisection, effective cost, break-even), scenario modeling, investment framing, and charting.

Build strategy: engine + core state built directly in main context (correctness-critical, needs cohesion); UI features delegated to two sequential fullstack developers sharing shadcn primitives to avoid file conflicts and preserve context; IO module (JSON/CSV) developed in parallel. Result: 58 unit tests (engine math + IO), zero TypeScript errors, `npm run build` passes. Reference EMI hand-verified: 7,633,395.32 VND for 1B principal @6.8% fixed 20y.

## The Brutal Truth

Code review flagged three issues that slipped past initial test suite. The shallow assertions (ranges instead of exact values for headline metrics) let a **critical financial correctness bug propagate**: `effectiveInterestCost()` was returning EAR (effective annual rate, ~7.08%) but labeled and used as nominal (7.08% / 12 monthly would be wrong bank comparison). This broke the fundamental promise—a tool for financial decisions must not misrepresent cost to the user.

The other two issues—loose JSON validation and float round-trip in money inputs—are less glamorous but equally destructive in production. Loose validation means a malformed import silently wipes the user's entire loan configuration. Float round-tripping on money (parseFloat → Math.round → String) silently loses precision on anything beyond 2 decimals, breaking the Decimal.js discipline we set up.

The frustrating part: tests were "passing" because I was asserting ranges (6.9–7.1% effective cost) instead of *exact* expected values. That's not testing; that's theater. A tight enough assertion would have caught the mislabel immediately.

## Technical Details

**Effective Interest Cost bug**: Function computed EAR correctly but returned it under a variable name suggesting nominal. User sees 7.08, assumes it's comparable to a 6.8% bank quote (which is nominal), and would make wrong decisions. Fix: added `annualize: 'effective' | 'nominal'` option to `irr()` function; `effectiveInterestCost()` now explicitly calls `irr(..., { annualize: 'nominal' })` to report monthly rate × 12 (the number users see on bank documents). `irr()` itself remains effective-annual for investment-return framing.

**JSON import validation**: `Config.fromJSON()` accepted any object with a `principal` field, didn't validate required nested properties (e.g., `repayment.startDate`), didn't reject unknown top-level keys. Upstream code crashed on undefined access. Added depth validation: required fields enforced, unknown keys logged + rejected, array elements validated for shape. Tests verify malformed imports throw before UI can consume them.

**Money input handling**: Five entry points (principal, rate, loan tenure, prepayment amount, additional borrowing) used `parseFloat(input) → Math.round(n * 100) / 100 → String(result)`. On 1,000,000.67 VND, this becomes `1000000.67 → 100000067 → 1000000.67` (looks okay) but on 1.2345M becomes `1000000 + 0.67` after the round, losing the last two decimals. Applied `sanitizeMoneyInput(str): string` across all five sites—parses to Decimal, rejects non-decimal input, returns fixed-point string.

## What We Tried

1. **Range assertions on metrics** → Masked the EAR/nominal confusion. Switched to exact-value assertions for all financial headline metrics (effective cost, NPV, IRR, break-even month).
2. **Partial JSON validation** → Caught surface-level errors but let malformed nested objects slip through. Implemented recursive validation for all `Config`, `Scenario`, `LoanExtra` shapes with required field checks.
3. **Float round-trip for money** → Silently lost precision on edge cases. Added explicit Decimal parsing with string serialization; no float intermediates.

## Root Cause Analysis

**Effective cost mislabel**: Chose `irr()` function to return effective-annual (correct for investment comparisons), but the calling code `effectiveInterestCost()` didn't explicitly re-annualize to nominal before returning. Assumption: the function name was clear enough. It wasn't—nominal vs. effective is the most common confusion point in consumer finance.

**Loose JSON validation**: Assumed upstream code would validate before calling `fromJSON()`. But JSON import is a boundary—external data, untrusted shape. Validation should be defense-in-depth at the boundary, not in calling code.

**Money float round-trip**: Used the simplest approach (parseFloat, round, stringify) without questioning precision loss on edge cases. Decimal.js was in the stack specifically to avoid this; not using it in input handling was inconsistent.

## Lessons Learned

1. **Assert exact financial values, not ranges.** A test that allows 6.9–7.1% when the function should return exactly 7.08% is not testing—it's hiding bugs. Precision is the point of this tool. Tight assertions caught the effective-cost mislabel in the code review phase instead of after user reports.

2. **Validate at boundaries, not assumptions.** JSON import is a trust boundary. `fromJSON()` must assume the input is malformed and validate defensively—required fields, element shapes, no unknowns. Relying on calling code to validate first is a bug waiting to happen.

3. **Use the right tool for the job—then use it everywhere.** Decimal.js was in the stack to avoid float precision issues. Using it in engine but not in UI inputs is a half-measure. Apply it at *all* money entry points or accept float-based rounding everywhere; don't mix.

4. **Test financial correctness explicitly.** A test pass on a loan engine means nothing if the test doesn't verify against hand-calculated reference values. EMI for 1B VND @6.8% 20y should be exactly 7,633,395.32. Test it. Don't trust "close enough."

## Next Steps

- [ ] **Backlog**: Consider an integration test that covers a realistic loan scenario end-to-end (import → recalculate → export) to catch boundary-to-engine misalignments.
- [ ] **Documentation**: Add a comment in `effectiveInterestCost()` clarifying the nominal/effective distinction and why we re-annualize. Future readers will thank you.
- [ ] **Code patterns**: Establish a pattern: all `fromJSON()` implementations use the same defensive validation template. Copy-paste is safer than "we'll remember to validate."
- [ ] **Known limitations**: Day-insensitive `monthsBetween()` for repayment→month mapping is intentionally approximate (common in consumer finance, acceptable for dashboard display). Investment "net worth" ignores home equity (cancels in comparison scenarios). Document these assumptions in a README note for users.

## Unresolved Questions

- How precise should early-repayment amortization be on floating-rate loans? Current approach recomputes EMI at each rate-change step; strict parity with a real bank's calculations may require rate-lock windows. No user complaint yet—defer.
- Should scenario diffs highlight *which* input changed (e.g., "Scenario B differs: rate +1%")? Nice-to-have; not in MVP.

---

**Commit**: 6ac63e1 | **Branch**: feat/financial-decision-tool
