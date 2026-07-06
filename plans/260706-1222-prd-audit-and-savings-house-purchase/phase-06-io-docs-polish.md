# Phase 6 — Import/Export Extension + Docs + Polish

## Context Links
- PRD §20 (Import/Export), §21 (Architecture), §23–28
- Red team: `reports/red-team-260706-1432-consolidated-findings.md` (F10 CSV injection)
- IO: `src/lib/io/csv-export.ts`, `json-state.ts`, `import-export-bar.tsx`
- Docs: `docs/codebase-summary.md`, `system-architecture.md`, `code-standards.md`, roadmap/changelog
- Depends on: Phase 4, Phase 5 (all new surfaces must exist)

## Overview
- **Priority:** P2
- **Status:** completed
- **Description:** Extend export to savings/withdrawal/house-plan data with
  formula-injection-safe CSV, confirm full JSON round-trip of all slices, update docs,
  and do end-to-end polish.

## Red-team deltas folded in
- **F10 (High, CSV half):** the existing `toCsv` escaper handles quotes/commas only.
  User-controlled text (account name/bank, requirement purpose, action strings) can be
  `=HYPERLINK(...)` / `=cmd|...` and EXECUTE in Excel/Sheets. Harden the SHARED escaper
  with OWASP CSV-injection mitigation. (Import bounds + domain validation already landed
  in P4/P5.)

## Requirements
Functional:
1. CSV export: savings portfolio, withdrawal plan / strategy comparison, house-plan
   cash-flow timeline — via a formula-injection-safe escaper.
2. JSON: full round-trip of all slices verified (validators already in P4/P5).
3. Docs: update codebase-summary, system-architecture, code-standards (day-count +
   dependency direction), roadmap + changelog.

Non-functional: pure string builders (download stays in UI); files < 200 lines.

## Architecture
```
src/lib/io/
  csv-export.ts           # HARDEN shared toCsv (formula-injection); keep loan builders
  savings-csv-export.ts   # savingsAccountsToCsv, withdrawalPlanToCsv, strategyComparisonToCsv, housePlanCashflowToCsv
  savings-csv-export.test.ts
src/components/io/
  import-export-bar.tsx   # + new CSV export buttons (context-aware)
```

## Related Code Files
**Create:**
- `src/lib/io/savings-csv-export.ts`
- `src/lib/io/savings-csv-export.test.ts`

**Modify:**
- `src/lib/io/csv-export.ts` — harden shared `toCsv` escaper (export it for reuse)
- `src/lib/io/index.ts` — export new builders
- `src/components/io/import-export-bar.tsx` — savings/house CSV buttons (guarded by data)
- `docs/codebase-summary.md` — savings-engine module table + savings/house components + persist v3
- `docs/system-architecture.md` — savings-engine layer, dependency direction, §27 write-back, date-safety layer
- `docs/code-standards.md` — Actual/365 day-count + deposit-exclusive convention
- `docs/development-roadmap.md` / `docs/project-changelog.md` — §23–28 delivered, §1–22 fixes (create if absent)

## Implementation Steps
1. **Harden `toCsv` (F10).** In `csv-export.ts`, extend the `escape` fn: if a cell value
   (after String()) starts with `=`, `+`, `-`, `@`, TAB (\t), or CR (\r), prefix a
   single quote `'` BEFORE applying the existing quote/comma escaping. Export `toCsv`
   (and the escaper) so `savings-csv-export.ts` reuses it (DRY, single escaper). Add a
   hostile-name test: account name `=HYPERLINK("http://x","y")` → cell starts with `'`.
2. **savings-csv-export.ts** — reuse the hardened `toCsv`:
   - `savingsAccountsToCsv(accounts)`: name, bank, principal, rate, deposit, maturity,
     payout, autoRenew, rule kind.
   - `withdrawalPlanToCsv(plan)`: account, withdraw amount, principal used, lost
     interest, penalty, after maturity, renewal warning.
   - `strategyComparisonToCsv(comparison)`: strategy, lost interest, penalty, total
     cost, recommended.
   - `housePlanCashflowToCsv(plan)`: monthly cash-flow rows (all columns).
   - Emit raw decimal strings (no locale formatting).
3. **Tests** — header + sample row per builder; the hostile-name injection test.
4. **JSON round-trip** — add a full-state fixture (loan + savings + requirements +
   housePlan v3) to `json-state.test.ts` asserting lossless round-trip; a legacy
   loan-only fixture that imports with slices defaulted. (Validators already in P4/P5.)
5. **import-export-bar.tsx** — add buttons: "Xuất tài khoản tiết kiệm (CSV)", "Xuất kế
   hoạch rút tiền (CSV)", "Xuất so sánh chiến lược (CSV)", "Xuất dòng tiền mua nhà
   (CSV)". Each guarded (render only when the relevant derived data is non-empty). Use
   `downloadFile`. Group under a dropdown if the bar gets crowded.
6. **Docs** — update the four docs + roadmap/changelog. In system-architecture document:
   savings-engine is a sibling pure library; dependency direction savings-engine →
   loan-engine (never reverse); Actual/365 day-count; persist version 3 migration; the
   date-safety layer (parseDate throws + validators + rehydrate normalize + error
   boundary); §27 config.amount write-back flow.
7. **Polish pass** — verify all new tabs render with empty state (no accounts) and no
   console errors; confirm §27 Apply + revert + staleness and house-plan work
   end-to-end; consistent VND formatting; run full `npm run typecheck && npm run lint &&
   npm run test && npm run build`.

## Todo List
- [x] Harden shared toCsv (formula-injection prefix) + hostile-name test — F10
- [x] savings-csv-export.ts (4 builders reusing hardened toCsv) + tests
- [x] io barrel exports
- [x] json-state full round-trip + legacy compat tests
- [x] import-export-bar new CSV buttons (guarded)
- [x] docs: codebase-summary / system-architecture / code-standards
- [x] docs: roadmap + changelog
- [x] end-to-end polish + build green

## Success Criteria
- User-controlled text starting with `= + - @`/tab/CR is neutralized in CSV (test proves).
- All new slices export to JSON and re-import losslessly; legacy files still import.
- CSV exports open cleanly in a spreadsheet for portfolio, withdrawal, strategy, house.
- Docs describe savings-engine, dependency direction, date-safety, and new features.
- Full build + all tests green; no console errors; empty states render.

## Risk Assessment
| Risk | L×I | Mitigation |
|------|-----|-----------|
| CSV formula injection (F10) | resolved | OWASP prefix in shared escaper + hostile-name test |
| toCsv duplication drifts | L×L | Single exported escaper reused by both builders |
| json-state > 200 lines | M×L | Split validators into `state-validators.ts` if needed |
| Docs drift from final code | M×M | Update docs last, after P4/P5 merged; grep component names to confirm |

## Security Considerations
LocalStorage-only. CSV export is client-side only; the injection hardening protects the
user's OWN spreadsheet app when they open an exported file containing hostile text they
imported earlier. All import paths validated + bounded (P4/P5). No secrets, no network.

## Next Steps
Final phase. On completion the plan's Definition of Done is met. Recommend a
`code-reviewer` pass over `savings-engine`, the date-safety layer, and the §27
write-back before merge.
