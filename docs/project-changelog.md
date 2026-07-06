# Project Changelog

## Unreleased — PRD Audit Fixes + Savings & House Purchase Planner (§23–28)

Branch: `feat/financial-decision-tool`. Six-phase delivery; see
`plans/260706-1222-prd-audit-and-savings-house-purchase/plan.md`.

### Added
- **Savings engine** (`src/lib/savings-engine/`, pure, sibling to `loan-engine`):
  term-deposit Actual/365 simple-interest accrual, early-withdrawal cost by
  rule kind (lose-all-interest / demand-interest / fixed-penalty / custom),
  withdrawal optimizer (§25), 4-strategy comparison with recommendation (§26),
  multi-requirement cash planner (§24), financial-impact calculator (§27),
  full house-purchase planner with month-by-month cash-flow + net-worth
  projection and recommended actions (§28, incl. Investment Portfolio input).
- **Store:** `savingsAccounts`, `cashRequirements`, `housePlan` slices;
  LocalStorage persist bumped to `version: 3` (key unchanged: `fdp-state-v1`).
  New derived hooks `useDerivedSavings`, `useDerivedHousePlan` with per-call
  error isolation (F5) so one bad record can't blank a whole tab.
- **UI:** "Tiết kiệm" (Savings) and "Mua nhà" (House) tabs — account/
  requirement CRUD, withdrawal optimizer panel, strategy comparison table,
  financial-impact panel with Apply-to-loan/revert/staleness (F15d), full
  house-purchase planner form + cash-flow table + net-worth chart + action
  timeline.
- **IO:** savings/withdrawal/strategy/house-cashflow CSV exporters
  (`savings-csv-export.ts`), each button in the toolbar self-guards on its
  derived data being non-empty. Full JSON round-trip of every slice verified;
  legacy v1/v2-era exports still import (defaulted, F3).
- **Docs:** `docs/development-roadmap.md`, `docs/project-changelog.md` created;
  `docs/codebase-summary.md`, `docs/system-architecture.md`,
  `docs/code-standards.md` updated for the savings-engine module, dependency
  direction, date-safety layer, Actual/365 day-count convention, and §27
  write-back flow.

### Fixed
- **5 PRD §1–22 PARTIAL gaps** closed (see `phase-01-audit-gap-and-math-smell-
  fixes.md` for the itemized list) and 6 flagged math smells resolved.
- **Date-safety hardening (F4, Critical):** `parseDate` throwing on invalid
  ISO is now safe end-to-end — import validators, rehydrate/migrate
  normalization (`normalize-persisted-state.ts`), an app-level error
  boundary, and lenient display formatters all cooperate so one malformed
  date can never white-screen the app.
- **CSV formula injection (F10, High, red team):** the shared `toCsv` escaper
  (`src/lib/io/csv-export.ts`) now applies an OWASP-style guard — any cell
  starting with `= + - @` or TAB/CR is prefixed with a leading `'` before
  quote/comma escaping — protecting every CSV export (loan + savings/house),
  not just the new ones. Strictly-numeric cells (pattern `^-?\d+(\.\d+)?$`) are
  exempt from the guard since they cannot be formulas; non-numeric text (names,
  labels) retains the uniform guard.
- **Import validation (F10):** every new slice (`savingsAccounts`,
  `cashRequirements`, `housePlan`) is domain- and bounds-validated on import
  (amount caps, rate ranges 0–100%, date ordering, collection-size caps) —
  malformed or oversized data is rejected, never silently coerced.

### Security
- CSV-injection mitigation is client-side only (LocalStorage app, no backend/
  network); it protects the user's own spreadsheet app when re-opening a file
  that contains hostile text they imported earlier from another source.

### Post-Implementation Review Fixes (2026-07-06)
Code reviewer pass identified 8 findings; 6 critical fixes applied:
- **H-1:** Added bounds validation for loan config `termYears` (1–50) and `amount` 
  (0–1e15) in import validator, form clamp, and rehydrate normalizer → prevents 
  import-based DoS freeze.
- **H-2:** Added ISO-date validation for scenario strategy bonus repayments in 
  import validator and rehydrate normalizer → prevents crash-loop from invalid 
  persisted dates.
- **M-1:** Fixed §17 early-repayment penalty-period reference-frame mismatch 
  (break-even months were measured from loan start; remaining months from first 
  extra → now consistent).
- **M-2:** Added numeric-cell exemption to CSV formula-injection escaper → 
  negative money in exports (esp. house-ledger deficits) now export as proper 
  numbers, not text.
- **M-3:** Fixed house-planner cash-flow ledger: auto-renew deposits no longer 
  credited as maturity cash inflow (honors F7 auto-renew warning).
- **M-4:** Fixed §27 financial-impact net-worth calculation: now includes 
  principal from untouched savings accounts + excess withdrawn cash.

2 LOW items deferred as documented behavior (F8 approximation + VI localization).
All 180 tests pass post-fix.

## Initial Release — Loan Optimization & Financial Decision Planner (PRD §1–22)

Core amortization engine (EMI/equal-principal, fixed/floating rates, penalty
rules), early-repayment scenarios, NPV/IRR/break-even metrics, repay-vs-invest
comparison, charts, and JSON/CSV import-export. Zustand + LocalStorage
persistence. Full tabbed UI.
