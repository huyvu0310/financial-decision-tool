# Development Roadmap

## Phase 0 — Loan Optimization & Decision Planner (PRD §1–22)

**Status:** Complete.

Core loan engine (`src/lib/loan-engine/`): EMI/equal-principal amortization,
fixed/floating rates, penalty rules, early-repayment scenarios, NPV/IRR/
break-even metrics, repay-vs-invest comparison, charts, JSON/CSV import-export.
Zustand store + LocalStorage persistence. Full tabbed UI (Dashboard, Config,
Repayments, Schedule, Charts, Scenarios, Analysis).

## Phase 1 — PRD Audit Fixes + Savings & House Purchase Planner (PRD §23–28)

**Status:** Complete (branch `feat/financial-decision-tool`).

Two workstreams delivered together:

**(A) §1–22 hardening** — closed all 5 user-facing PARTIAL gaps and 6 flagged
math smells from the PRD audit; added the date-safety layer (§4 below).

**(B) §23–28 — Savings portfolio & house-purchase planner**, built as a
sibling pure library `src/lib/savings-engine/` (one-way dependency:
savings-engine → loan-engine leaf modules only, never the reverse):

| Sub-phase | Delivered |
|-----------|-----------|
| P1 | §1–22 gap/math-smell fixes, date-safety layer (`parseDate` throws + import validators + rehydrate normalization + error boundary + lenient formatters) |
| P2 | Savings engine core: `types.ts`, `term-deposit-engine.ts` (Actual/365 simple interest), `early-withdrawal-engine.ts` |
| P3 | `withdrawal-optimizer.ts` (§25 optimal plan, §26 4-strategy comparison), `cash-requirement-engine.ts` (§24), `financial-impact.ts` (§27) |
| P4 | Store slices (`savingsAccounts`, `cashRequirements`, minimal `housePlan`), persist `version: 2`, full §23–27 UI (Savings tab) |
| P5 | `house-purchase-engine.ts` + `house-purchase-cashflow.ts` (§28 full month-by-month projection incl. Investment Portfolio input), `housePlan` extended to persist `version: 3`, House tab UI |
| P6 | Savings/house CSV exports, OWASP CSV-injection hardening (shared `toCsv` escaper, F10), full JSON round-trip + legacy v1/v2 compat verification, docs refresh |

**Definition of done met:** all 5 PARTIAL gaps closed; §23–28 fully functional
incl. §28 Investment Portfolio; 180 tests passing (`npx vitest run`); typecheck/
lint/build green; state round-trips through JSON including all new slices,
legacy files still import. Post-review: 8 findings identified (6 critical fixes
applied; 2 LOW items deferred as documented behavior).

## Backlog / Not Yet Started

Deliberately OUT of scope for Phase 1 (see plan `260706-1222-prd-audit-and-
savings-house-purchase/plan.md` for rationale):

- Auto-renew multi-term rollover simulation (past-maturity cost is priced;
  full reinvestment projection is not modeled)
- Savings-interest tax modeling (not in PRD, deleted per F11)
- Multi-currency / FX
- Cloud sync (LocalStorage-only today)
- Per-side asymmetric inflation modeling (§18 inflation stays presentation-
  layer only, symmetric divisor)

Longer-horizon ideas carried over from the original loan-tool roadmap:
multiple concurrent loans, refinancing engine, weekly/bi-weekly repayment
cadence, bank-specific rule packs, React Native port, AI-assisted
recommendations.

## Maintenance Notes

- Keep `docs/codebase-summary.md`, `docs/system-architecture.md`, and
  `docs/code-standards.md` in sync whenever a module is added/renamed —
  drift here misleads future contributors and agents faster than no doc at all.
- Update `docs/project-changelog.md` alongside any user-facing feature or fix.
