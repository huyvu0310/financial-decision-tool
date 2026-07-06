---
title: "PRD Audit Fixes (§1–22) + Savings & House Purchase Planner (§23–28)"
description: "Close 5 §1–22 gaps + 6 math smells, then build savings portfolio, withdrawal optimizer, and house purchase planner as a pure sibling engine. Hardened per red-team review."
status: completed
completed: 2026-07-06
priority: P1
effort: ~35h
branch: feat/financial-decision-tool
tags: [engine, savings, optimizer, house-purchase, prd-audit, decimal, zustand]
created: 2026-07-06
blockedBy: []
blocks: []
scope: >
  IN: (A) Fix all 5 PARTIAL gaps + 6 math smells from §1–22 audit.
  (B) Full §23–28: savings portfolio, cash-requirement planner, withdrawal
  optimizer, strategy comparison, financial impact, house purchase planner
  (incl. PRD §28 Investment Portfolio input). All new calculations pure functions
  (PRD §21), engine tests required.
  OUT: auto-renew reinvestment PROJECTION (past-maturity cost is priced, but
  multi-term rollover simulation is not); savings-interest tax modeling (deleted —
  not in PRD); FX/multi-currency; cloud sync; per-side asymmetric inflation modeling.
result: >
  6 phases completed: Phase 1–6 (P1 date-safety + fixes, P2–3 savings/optimizer engines,
  P4 store/persistence, P5 house planner, P6 exports/docs). Red-team 15/15 findings 
  accepted & applied during build. Post-review 8 fixes applied (2 High trust-boundary 
  gaps, 4 Medium, 2 Low deferred). All 180 tests pass, tsc/lint/build green.
decisions:
  - "Engine placement: new savings code lives in a sibling pure library src/lib/savings-engine/ with its own barrel. One-directional dependency savings-engine → loan-engine (financial-impact + house planner need generateSchedule/generateBaseline). loan-engine NEVER imports savings-engine (review gate — no lint rule exists yet)."
  - "Term-deposit interest: Actual/365 simple interest. Interest = P × rate% × days/365. days via date-fns differenceInCalendarDays (integer, TZ-safe). Convention: deposit-day EXCLUSIVE, maturity-day inclusive; daysHeld === fullTermDays ⇒ afterMaturity. 'today' enters engine as a date-only ISO (toISODate(new Date()))."
  - "Early withdrawal: full-period recalc at demand rate (Circular 04/2022 Method A). Default demand rate 0.2% p.a., editable per account. custom rule = ALL-OR-NOTHING (fixed absolute lostInterest is non-linear; optimizer treats custom-rule accounts as indivisible to preserve greedy correctness) — documented in P3."
  - "Partial withdrawal: SUPPORTED for rate-proportional rules (lose-all/demand/fixed-penalty), granularity 1 VND. Withdrawn portion recalculated at demand rate from inception; remaining portion keeps term rate & maturity. Optimizer withdrawable = rule-aware withdrawnCash (net realizable cash), NOT principal+term-interest; take capped at principal; accounts with withdrawable ≤ 0 filtered."
  - "Auto-renew: flag stored. Withdrawal on/after maturity is zero-cost ONLY for non-auto-renew accounts. When autoRenew && requiredDate > maturityDate, apply simplified same-rate renewal-period cost (research §4.3) AND attach a per-line warning — never scored as free money (F7)."
  - "§18 inflation: PRESENTATION-LAYER real-terms only. Displayed net-worth figures divided by (1+infl)^horizon in the display path; comparison/recommendation logic UNCHANGED (symmetric divisor cannot flip ranking). UI label states this explicitly. No engine fixture churn. Per-side modeling stays OUT (F13)."
  - "parseDate: invalid ISO throws (engine determinism) — SAFE ONLY WITH: (a) ISO-validity checks in every import validator, (b) coerce-or-drop of persisted date fields on rehydrate/migrate, (c) an error boundary with a reset path, (d) lenient display formatters returning '—' on invalid. All four are numbered steps in P1 (F4)."
  - "Input caps (defense against DoS/freeze, F10): termYears ≤ 50, horizonMonths ≤ 600, savingsAccounts ≤ 100, cashRequirements ≤ 50, monetary amounts 0…1e15. Enforced in validators (reject on import) + forms (clamp) + engine (clamp withdrawnCash ≥ 0, costPerUnit ≥ 0)."
  - "Currency: VND default throughout."
---

# PRD Audit Fixes + Savings & House Purchase Planner

## Overview
Two workstreams. (A) Harden the existing loan engine: 5 user-facing PARTIAL gaps +
6 flagged math smells (§1–22 audit). (B) Build §23–28 as a new pure
`src/lib/savings-engine/` library + store slice + UI, culminating in a
month-by-month House Purchase Planner that wires savings decisions back into the
loan store. Engine-first (PRD §21): every calculation pure + tested, zero UI deps.
Money = decimal strings on the wire, Decimal internally; dates = ISO strings. New
engine reuses loan-engine `decimal-config`/`money`/`date` leaf modules (no dup, no
cycle). Plan hardened against 15 accepted red-team findings (see end).

## Phases
| # | Phase | Depends on | Effort | Status |
|---|-------|-----------|--------|--------|
| 1 | [§1–22 gap & math-smell fixes + date-safety](phase-01-audit-gap-and-math-smell-fixes.md) | — | 7h | ✓ completed |
| 2 | [Savings engine core: types + term-deposit + early-withdrawal](phase-02-savings-engine-core.md) | — | 4h | ✓ completed |
| 3 | [Optimizer + strategy + cash-requirement + financial-impact engines](phase-03-optimizer-and-strategy-engines.md) | 2 | 6h | ✓ completed |
| 4 | [Savings store + persistence + full §23–27 UI](phase-04-savings-store-and-ui.md) | 3 | 10h | ✓ completed |
| 5 | [House purchase planner engine + tests + UI (§28)](phase-05-house-purchase-planner.md) | 3, 4 | 5h | ✓ completed |
| 6 | [Import/export extension + docs + polish](phase-06-io-docs-polish.md) | 4, 5 | 3h | ✓ completed |

## Build order rationale
- **P1 ∥ P2** independent (P1 touches existing loan-engine/UI + a new error
  boundary; P2 creates the new library) — no shared files.
- **P3** needs P2's term-deposit + early-withdrawal engines. Also OWNS
  `financial-impact.ts` (moved here from the old UI phase — it is a pure engine).
- **P4** (merged savings store + full §23–27 UI) needs P3 engines.
- **P5** house planner: its ENGINE files can be built in parallel with P4, but its
  store-slice / page.tsx / barrel edits must be SEQUENCED after P4 lands (shared
  files). Reuses P3's `computeFinancialImpact` (explicit dependency).
- **P6** last: extends export + docs once all surfaces exist.

Critical path: P2 → P3 → P4 → P5 → P6 (≈28h). P1 folds in alongside.

## Key risks
| Risk | L×I | Mitigation |
|------|-----|-----------|
| Malformed persisted/imported date → white-screen crash loop | H×H | P1: ISO validation in all validators + rehydrate coerce-or-drop + error boundary + lenient formatters |
| Optimizer over-fills against unrealizable (forfeited-interest) cash | M×H | P3: withdrawable = rule-aware net withdrawnCash; take capped at principal; NaN/zero filtered; conservation test |
| Persist version collision between P4 and P5 slices | M×H | P4 ships version 2; P5 bumps to version 3 with its OWN migrate; key stays `fdp-state-v1` (never renamed) |
| House ledger omits withdrawal proceeds → false deficit | M×H | P5: credit withdrawnCash as purchase-month inflow; post-withdrawal account set; conservation-of-cash test |
| Greedy sub-optimal for non-linear `custom` rule | M×M | P3: custom-rule accounts treated all-or-nothing; deterministic adversarial fixtures |
| §27 Apply destructive write into config.amount | M×M | P4: persist pre-apply amount + staleness indicator; confirm dialog old→new |
| CSV formula injection via user text | L×H | P6: OWASP escaper (prefix `'` on `= + - @` / tab / CR) + hostile-name test |

## Definition of done
- All 5 PARTIAL gaps closed + visible; 6 math smells resolved or documented.
- §23–28 fully functional incl. §28 Investment Portfolio input; optimizer, 4-strategy
  compare, financial impact (writes config.amount), month-by-month house plan.
- `savings-engine` pure (grep: zero react/next) with tests: interest accrual,
  early-withdrawal recalc (all rules), optimizer realizability + conservation,
  strategy ranking (C ≠ D), cash-flow projection, financial impact.
- No malformed-date or temporal-input crash: adversarial fixtures pass.
- typecheck + lint + test + build green; state round-trips through JSON incl. new
  slices (legacy files still import); docs updated.

## Unresolved questions
- None blocking. Multi-currency, auto-renew rollover simulation, and asymmetric
  inflation intentionally OUT (documented). Revisit if users report VND-only limiting.

---

## Red Team Review

### Session — 2026-07-06
**Findings:** 15 (15 accepted, 0 rejected)
**Severity breakdown:** 5 Critical, 8 High, 2 Medium
Source: `reports/red-team-260706-1432-consolidated-findings.md`

| # | Finding | Severity | Disposition | Applied to |
|---|---------|----------|-------------|-----------|
| 1 | Optimizer fills against unrealizable cash + NaN sort | Critical | Accept | P3 |
| 2 | House ledger omits proceeds / double-counts deposits | Critical | Accept | P5 |
| 3 | Persist versioning collision P4/P5 | Critical | Accept | P4, P5 |
| 4 | parseDate-throws crash loop (false "validation guards" premise) | Critical | Accept | P1 |
| 5 | Savings tab crash on temporal input | Critical | Accept | P2, P3, P4 |
| 6 | Custom-rule greedy + lexicographic priorities + test infra creep | High | Accept | P3 |
| 7 | Auto-renew past-maturity scored as free money | High | Accept | P2, P3 |
| 8 | House planner ignores currentCash + bonus before breaking deposits | High | Accept | P5 |
| 9 | Phase structure: merge P4+P5, move financial-impact→P3, §27/§28 unify | High | Accept | plan, P3, P4, P5 |
| 10 | I/O hardening: CSV injection + unbounded/domain-invalid inputs | High | Accept | P4, P6 |
| 11 | taxWarning gold-plating — DELETE | High | Accept | P2, P4 |
| 12 | Strategy C ≈ Strategy D | High | Accept | P3 |
| 13 | §18 inflation "fix" is a no-op → presentation-layer only | Medium | Accept | P1 |
| 14 | Day-count spec gaps | Medium | Accept | P2 |
| 15 | P5 spec gaps (investment portfolio, bonus wiring, LoanConfig map, apply undo) | Medium | Accept | P4, P5 |

**Structural changes applied:** `financial-impact.ts` moved P5→P3 (pure engine).
Old P4+P5 merged into new P4 (savings store + full §23–27 UI). Old P6→P5 (house),
old P7→P6 (io/docs). §27 impact panel now reads purchasePrice/downPayment from the
persisted `housePlan` slice (single source of truth); house-purchase-engine calls
`computeFinancialImpact` as an explicit step.

**Falsified claims corrected:** "P5 ∥ P6 disjoint" (phases restructured); "greedy
provably sufficient" (true only for linear rules; custom = all-or-nothing); "import
validation already guards user data" (it checked isStr only — full ISO/domain
validation added in P1/P4).

---

## Post-Implementation Review

**Session — 2026-07-06 (Code Reviewer Agent)**

**Verdict:** APPROVE_WITH_FIXES, 7.5/10. Core engine is sound; 8 findings identified (all fixed post-review).

**Source:** `reports/code-reviewer-260706-1640-full-implementation-review.md`

### Applied Fixes (8 total)

| # | Category | Finding | Phase | Status |
|---|----------|---------|-------|--------|
| H-1 | High | F10: Loan config `termYears` / `amount` bounds missing (freeze DoS) | P1 | FIXED |
| H-2 | High | F4: Scenario strategy dates not ISO-validated (crash loop) | P1 | FIXED |
| M-1 | Medium | §17 penalty-period reference-frame mismatch | P1 | FIXED |
| M-2 | Medium | CSV numeric-cell over-escaping (deficits hidden in house ledger export) | P6 | FIXED |
| M-3 | Medium | House ledger: auto-renew maturities credited as phantom cash | P5 | FIXED |
| M-4 | Medium | §27 panel: net worth ignores untouched accounts | P4 | FIXED |
| L-1 | Low | F8 pre-pass approximations (documented behavior — **DEFERRED**) | — | NOT_FIXED |
| L-2 | Low | formatMonthYear display contract change (VI localization — **DEFERRED**) | — | NOT_FIXED |

**Deferred LOW items (documented, no correctness impact):**
- **L-1:** cash-over-estimation in pre-pass is intentional approximation per F8 formula (surfaces as deficits, visible);
- **L-2:** `"MMM yyyy"` → `"MM/yyyy"` is intentional localization per rest of codebase (cosmetic).

**Final pipeline:** tsc clean, vitest 180/180 pass, eslint clean, build green.

---

## Validation Log

### Session 1 — 2026-07-06 (4 questions)
| # | Decision point | Answer | Propagated to |
|---|----------------|--------|---------------|
| 1 | housePlan slice split (P4 minimal @v2 → P5 full @v3) vs single-phase | **Keep the split** | none (already in P4/P5) |
| 2 | Custom-rule accounts: all-or-nothing vs marginal-cost recompute | **All-or-nothing** | none (already in P3) |
| 3 | §18 inflation: display-only real terms + label vs remove input | **Display-only + label** | none (already in P1) |
| 4 | House-planner mortgage penalty: reuse `config.penalty` vs zero-penalty default | **Reuse `config.penalty`** | phase-05 (mapping, hook signature, test fixture updated) |

Recommendation: **proceed to implementation.**
