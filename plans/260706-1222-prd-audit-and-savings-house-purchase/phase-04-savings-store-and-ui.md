# Phase 4 — Savings Store + Persistence + Full §23–27 UI

## Context Links
- PRD §23 (Portfolio), §24 (Cash Requirement), §25 (Optimizer), §26 (Compare), §27 (Impact)
- Red team: `reports/red-team-260706-1432-consolidated-findings.md` (F3, F5, F9, F10, F11, F15)
- Engines: Phase 3 (`optimizeWithdrawals`, `compareWithdrawalStrategies`,
  `planCashRequirements`, `computeFinancialImpact`)
- Store: `src/store/use-loan-store.ts`, `use-derived.ts`; persistence: `src/lib/io/json-state.ts`
- Depends on: Phase 3

## Overview
- **Priority:** P1 (largest phase — merged per F9)
- **Status:** completed
- **Description:** Extend the Zustand store with savings-account, cash-requirement,
  and a minimal housePlan slice; migrate persistence (version 1→2); add a derived
  savings hook with error state; and build ALL of §23–27 UI (portfolio, requirements,
  optimizer panel, strategy comparison, financial impact). This is the single savings
  phase — no separate optimizer-UI phase.

## Red-team deltas folded in
- **F9 (High):** old P4 (store+inputs) and P5 (optimizer/impact UI) MERGED — they
  shared the Savings tab + `page.tsx` + `use-derived-savings.ts`; splitting was a
  manufactured seam. `financial-impact.ts` now lives in P3 (engine); this phase only
  renders it. §27 panel reads purchasePrice/downPayment from the persisted `housePlan`
  slice (single source), bound to an explicit down-payment cash requirement — NOT a
  transient "currently selected plan".
- **F3 (Critical):** persist bumps to `version: 2` (savingsAccounts, cashRequirements,
  minimal housePlan) with a real `migrate` + idempotent per-field `??=` normalizer on
  every hydrate. Storage KEY STAYS `fdp-state-v1` (never renamed — renaming orphans all
  user data). P5 later bumps to version 3; this phase must not assume housePlan is
  fully populated.
- **F5 (Critical):** `useDerivedSavings` wraps engine calls in try/catch and returns an
  ERROR STATE (identifying the offending record) — never throws in render. Forms enforce
  `maturityDate > depositDate` and warn on past `requiredDate`.
- **F10 (High):** domain-aware + bounded validators (see step 3). CSV injection is P6;
  input CAPS + domain checks are enforced here in forms + import validators.
- **F11 (High):** NO taxWarning UI logic — at most one static info line.
- **F15(d) (Medium):** §27 "Apply to loan" persists a pre-apply amount snapshot +
  shows a staleness indicator when the source plan changes after apply.

## housePlan slice reconciliation (F3 + F9)
This phase INTRODUCES the `housePlan` slice at **version 2** with ONLY the fields §27
needs: `{ purchasePrice, downPayment, downPaymentRequirementId, preApplyLoanAmount,
appliedLoanAmount }`. P5 EXTENDS the same slice (currentCash, bonus, salaryIncrease,
investmentPortfolio, mortgage, monthlyIncome/expenses, horizon) at **version 3**. This
resolves the forward dependency (§27 in P4 needs a persisted single source) without a
version collision. `validateHousePlan` is introduced here for the P4 fields and
EXTENDED in P5 for the §28 fields.

## Requirements
Functional:
1. Store slices: `savingsAccounts`, `cashRequirements`, minimal `housePlan` + actions.
2. Persistence: version 2 + migrate + `??=` normalizer; key stays `fdp-state-v1`.
3. Import/export validation: domain-aware + bounded (F10) + ISO-valid (F4 reuse).
4. `useDerivedSavings()` with error state (F5): portfolio totals, requirement plans,
   optimizer plan for the down-payment requirement, strategy comparison, financial impact.
5. UI (§23–27): account manager+form, portfolio summary, requirement manager+form,
   optimizer panel, strategy comparison table, financial impact panel (+Apply).

Non-functional: hydration guard; no math in components; files < 200 lines; forms cap +
validate inputs.

## Architecture
Data flow:
```
UI form → store action (savingsAccounts / cashRequirements / housePlan)
        → persist v2 (key fdp-state-v1) → useDerivedSavings (useMemo → savings-engine, try/catch)
        → managers / summary / optimizer / comparison / impact render
§27 Apply (click only) → setConfig({amount: loanAmountNeeded}) + housePlan.preApplyLoanAmount snapshot
        → existing use-derived.ts recomputes loan
```

## Related Code Files
**Modify:**
- `src/store/use-loan-store.ts` — 3 slices, actions, partialize, version 2, migrate + normalizer
- `src/store/default-loan.ts` — DEFAULT_SAVINGS/DEFAULT_HOUSE_PLAN (minimal)
- `src/lib/io/json-state.ts` — validate + bound new slices; validateHousePlan (P4 fields)
- `src/lib/savings-engine/types.ts` — `CashRequirement`, minimal `HousePlanCore` type
- `src/lib/savings-engine/index.ts` — export those types
- `src/app/page.tsx` — "Tiết kiệm" tab with all §23–27 sections
- `src/lib/loan-engine/index.ts` — (only if a shared clamp/cap helper is added to money.ts)

**Create:**
- `src/store/use-derived-savings.ts` — derived hook with error state
- `src/components/savings/savings-account-form.tsx`
- `src/components/savings/savings-account-manager.tsx`
- `src/components/savings/savings-portfolio-summary.tsx`
- `src/components/savings/cash-requirement-form.tsx`
- `src/components/savings/cash-requirement-manager.tsx`
- `src/components/savings/withdrawal-optimizer-panel.tsx`
- `src/components/savings/strategy-comparison-table.tsx`
- `src/components/savings/financial-impact-panel.tsx`
- `src/components/savings/savings-error-notice.tsx` — renders useDerivedSavings error state (F5)

**Do NOT create:** `use-house-plan.ts` (housePlan is a slice of the existing store — F3).

## Implementation Steps
1. **types** — add `CashRequirement { id; purpose; amount; requiredDate }` and
   `HousePlanCore { purchasePrice; downPayment; downPaymentRequirementId?;
   preApplyLoanAmount?; appliedLoanAmount? }` to savings-engine; export from barrel.
2. **Store slices.** In `use-loan-store.ts`:
   - Extend `PersistedState` with `savingsAccounts: SavingsAccount[]`,
     `cashRequirements: CashRequirement[]`, `housePlan: HousePlanCore`.
   - Actions (mirror `extras`/`scenarios`): add/edit/remove for accounts + requirements;
     `setHousePlan(patch)`.
   - `initialState`: `[]`, `[]`, DEFAULT_HOUSE_PLAN.
   - `partialize`: include all three.
   - `version: 2`; `migrate(persisted, from)`: spread persisted, `??=` each new slice.
   - Add `normalizePersistedState(s)` run in migrate AND onRehydrateStorage: default
     missing slices, and (reusing P1 4c) coerce-or-drop invalid dates in accounts /
     requirements / housePlan; set `hydrationNotice` when anything was fixed.
   - **Key stays `fdp-state-v1`** — add a comment stating renaming would orphan data.
3. **Domain + bounded validators (F10).** In `json-state.ts`:
   - `validateSavingsAccounts`: each account — id str; principal decimal-parseable &
     0…1e15 & ≥ 0; interestRate 0–100; `isIsoDate(depositDate)` & `isIsoDate(maturityDate)`
     & `maturityDate > depositDate`; payout ∈ enum; rule.kind ∈ enum; if fixed-penalty
     `fixedPenaltyPercent` 0–100; if custom `customLostInterest` decimal-parseable ≤
     expected term interest; if demand `demandRate` 0–100. Cap array length ≤ 100.
   - `validateCashRequirements`: id/purpose str; amount decimal 0…1e15; `isIsoDate`
     requiredDate. Cap ≤ 50.
   - `validateHousePlan` (P4 fields): purchasePrice/downPayment decimal 0…1e15;
     downPaymentRequirementId str|undefined.
   - Default absent slices to `[]` / DEFAULT_HOUSE_PLAN (legacy files still import).
   - Reject non-numeric decimal strings (`"abc"`) BEFORE they reach `toDec` (which throws).
4. **Derived hook (F5).** `use-derived-savings.ts`: read slices; `useMemo` computes —
   wrapped in try/catch — portfolio total principal + accrued interest (as of date-only
   today), requirement plans (`planCashRequirements`), the optimizer plan +
   `compareWithdrawalStrategies` for the down-payment requirement, and
   `computeFinancialImpact`. On catch, return `{ error: { message, recordId } }` so
   `savings-error-notice.tsx` renders a fixable message instead of the tab dying.
5. **savings-account-form.tsx** — controlled inputs for all `SavingsAccount` fields
   (name, bank, principal money-input, interestRate, depositDate, maturityDate,
   payout select, autoRenew toggle, rule kind select + conditional fields). **Temporal
   validation (F5):** block submit unless `maturityDate > depositDate`; clamp caps
   (principal ≤ 1e15, rate 0–100, penalty% 0–100). Calls add/edit action.
6. **savings-account-manager.tsx** — list with maturity/rate/principal, edit/delete,
   "Add account" dialog. Hydration guard.
7. **savings-portfolio-summary.tsx** — cards: total principal, total accrued interest,
   count. Optional single static info line about tax being user's responsibility (F11 —
   NO computed warning).
8. **cash-requirement-form.tsx + cash-requirement-manager.tsx** — CRUD purpose/amount/
   requiredDate; warn (non-blocking) if requiredDate is in the past (F5); cap amount.
9. **withdrawal-optimizer-panel.tsx** — select a `CashRequirement` (or the down-payment
   one) → render optimizer plan lines (account, withdraw amount, lost interest,
   after-maturity + renewalWarning badges) + totals; INSUFFICIENT_FUNDS + excluded
   (not-yet-deposited) messaging.
10. **strategy-comparison-table.tsx** — 4 rows (label, lost interest, penalty, total
    cost); highlight `recommendedId`.
11. **financial-impact-panel.tsx (§27, F9/F15d)** — purchasePrice + downPayment read
    from `housePlan` slice (edits call `setHousePlan`); bound to the down-payment
    requirement's optimizer plan; render `FinancialImpact`; "Áp dụng vào khoản vay"
    button (click-only) → `setConfig({amount: loanAmountNeeded})` + store
    `housePlan.preApplyLoanAmount` (old amount) & `appliedLoanAmount`. Show a confirm
    dialog (old→new) and a "revert" using `preApplyLoanAmount`. Show a STALENESS badge
    when the current plan's `loanAmountNeeded` ≠ `appliedLoanAmount`.
12. **savings-error-notice.tsx** — renders `useDerivedSavings().error` as a fixable
    banner naming the offending record.
13. **page.tsx** — add "Tiết kiệm" tab mounting: portfolio summary, account manager,
    requirement manager, optimizer panel, strategy table, impact panel, error notice.
14. **Tests** — `json-state` round-trip incl. all new slices; legacy v1 file (no slices)
    still imports; a hostile import (bad date, principal 1e18, rate 9999, negative
    custom) is REJECTED. (Engine math tests already in P2/P3.)
15. `npm run typecheck && npm run lint && npm run test`.

## Todo List
- [x] savings-engine types: CashRequirement + HousePlanCore + barrel export
- [x] Store slices + actions + partialize + version 2 migrate + normalizer (key fdp-state-v1) — F3
- [x] json-state domain+bounded validators (accounts/requirements/housePlan) + ISO + caps — F10/F4
- [x] use-derived-savings hook with try/catch error state — F5
- [x] savings-account-form (+ temporal validation + caps) — F5/F10
- [x] savings-account-manager
- [x] savings-portfolio-summary (static tax info only) — F11
- [x] cash-requirement-form + manager (past-date warn)
- [x] withdrawal-optimizer-panel (renewalWarning + excluded messaging)
- [x] strategy-comparison-table (highlight recommended)
- [x] financial-impact-panel (housePlan single source + apply undo + staleness) — F9/F15d
- [x] savings-error-notice
- [x] page.tsx Savings tab
- [x] json-state round-trip + legacy + hostile-import tests
- [x] typecheck / lint / test green

## Success Criteria
- CRUD savings/requirements/housePlan persist across reload; legacy v1 state + old JSON
  import cleanly (slices defaulted).
- Hostile import rejected with clear message; a bad persisted date shows the hydration
  notice, not a crash (F4/F5).
- Optimizer + strategy + impact render; §27 Apply updates loan, snapshots the old
  amount, offers revert, and flags staleness when the plan changes.
- Savings tab never white-screens on temporal/invalid input (error notice renders).

## Risk Assessment
| Risk | L×I | Mitigation |
|------|-----|-----------|
| Migration corrupts existing loan state (F3) | M×H | migrate spreads old state untouched, only ADDS slices; v1-fixture test; key unchanged |
| Version collision with P5 (F3) | resolved | P4=v2, P5=v3 with own migrate; documented reconciliation |
| useDerivedSavings throws in render (F5) | resolved | try/catch → error state UI |
| Unbounded/garbage input freezes tab (F10) | resolved | caps + domain validators in forms + import |
| §27 destructive Apply loses loan amount (F15d) | resolved | preApplyLoanAmount snapshot + confirm + revert + staleness |

## Security Considerations
LocalStorage-only. Domain+bounded validation on import prevents malformed/oversized
objects reaching the engine (DoS + phantom-money via negative custom cost). §27 Apply is
the only write into loan config; it is user-confirmed and reversible.

## Next Steps
Unblocks P5 (house planner extends housePlan slice + reuses optimizer/impact) and P6
(export of savings/impact results + docs).
