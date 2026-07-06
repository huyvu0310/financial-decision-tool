# PRD Audit & Implementation Planning Session

**Date**: 2026-07-06
**Severity**: High (5 Critical plan flaws caught pre-implementation)
**Component**: Planning / PRD §1–22 audit / savings & house-purchase design
**Status**: Completed — plan ready for implementation

## What Happened

Created 6-phase implementation plan at `plans/260706-1222-prd-audit-and-savings-house-purchase/` covering (A) fixes for 5 PARTIAL gaps + 6 math smells found by auditing the shipped §1–22 loan engine, and (B) new PRD §23–28: savings portfolio, cash-requirement planner, withdrawal optimizer, strategy comparison, financial impact, house purchase planner. Extended PRD.md with §23–28 (previously only §1–22 on disk). Hard-mode flow: parallel domain research (VN term-deposit math, Circular 04/2022 early-withdrawal recalc, greedy optimizer) + codebase audit → 7-phase draft → 4-reviewer red team → restructured to 6 phases → validation interview (4 decisions) → 6 tasks hydrated (~35h, P1 ∥ P2 → P3 → P4 → P5 → P6).

## The Brutal Truth

The first plan draft contained design flaws that would have shipped wrong financial answers. All were caught by adversarial review BEFORE any code was written — none of these exist in the shipped app; they existed in the plan:

- The drafted optimizer defined `withdrawable = principal + term-rate accrued interest`, but early withdrawal actually pays principal + demand interest (~0.2% p.a.). It would have counted forfeited interest as spendable cash and reported "OK" on underfunded down payments.
- The drafted house-planner ledger booked the down payment as an outflow but never credited the withdrawal proceeds funding it, and left withdrawn accounts in the maturity timeline — every savings-funded plan would show a false deficit, then phantom-credit already-spent deposits.
- The draft also invented a `taxWarning` feature (hardcoded 360k VND threshold) the PRD never asked for.

The red team falsified three of the plan's own claims in minutes: "import validation already guards user data" (validators only check `isString` — verified in `json-state.ts`), "greedy is provably sufficient" (false for non-linear `custom` withdrawal rules), and "P5 ∥ P6 own disjoint files" (both touched page.tsx, the barrel, and one had an undeclared dependency on the other's module).

## Technical Details

**§1–22 audit (shipped code)** — 5 PARTIAL gaps: yearsReduced computed but never rendered (§11); recommendation lacks "break-even exceeds remaining penalty period" logic (§17); inflation input collected but unused (§18); 4 of 5 advanced metrics engine-only, no UI (§19); no scenario CSV export (§20). 6 math smells incl. fixed-fee penalty multiplying per repayment within a month, fixed-annual strategy ignoring its month field, `parseDate` silently coercing invalid dates to today.

**Red team**: 34 raw findings from 4 hostile lenses (security, failure-mode, assumption, scope) → 15 consolidated, all accepted. Criticals: optimizer unrealizable-cash fill; house-ledger proceeds omission/double-count; persist-version collision (P4 and P5 both shipping "version 2"); parseDate-throws over shape-only validation = persistent white-screen loop with no error boundary; savings-tab render crash on legitimate temporal input (future-dated deposits).

**Validated decisions** (interview, logged in plan.md): housePlan slice split P4-minimal@v2 / P5-full@v3; custom-rule accounts all-or-nothing in the greedy optimizer; §18 inflation = presentation-layer real terms with explicit UI label (symmetric discount can never flip the recommendation); house-planner mortgage reuses `config.penalty` — this flipped the planner's zero-penalty default and was propagated into phase-05.

## Lessons Learned

1. **Throws over persisted user data are a crash loop, not validation.** Every engine throw needs: domain-aware validators, rehydrate coerce-or-drop, an error boundary with reset, lenient display formatters. Bundled as 4 numbered steps in phase-01.
2. **Optimization math must be defined in realizable cash, not nominal balances.** "Withdrawable" meant two different things in two adjacent phases; the contract violation (`take > principal`) was written into the plan itself.
3. **Adversarial review before implementation pays immediately.** Multiple reviewers independently found the same Criticals (good signal), and verification against actual source falsified plan claims a normal review would have trusted.
4. **Watch for planner gold-plating.** taxWarning spanned engine+hook+UI+tests across 2 phases before anyone asked whether the PRD wanted it.

## Next Steps

1. Optionally commit the ~38 uncommitted working-tree files (earlier UI polish) + PRD/plan files before implementation.
2. Run `/ck:cook /Users/felius/work/financial-decision-tool/plans/260706-1222-prd-audit-and-savings-house-purchase/plan.md` (fresh session recommended). Tasks #1–6 hydrated with dependency chain.
3. Per plan DoD: engine tests for accrual, early-withdrawal recalc (all rules), optimizer realizability + conservation-of-cash, strategy C ≠ D, cash-flow projection; adversarial malformed-date fixtures must pass.
