# Phase 12 — Import/Export, Engine Tests & Polish

**Priority:** Medium · **Status:** not-started · **Depends on:** 11

## Overview
Round out the app: data portability (§20), the minimal engine test suite (per scope decision),
and final polish.

## Import / Export (§20)
- **JSON:** export full app state (config, extras, scenarios, investment params); import restores it
  via `store.importState` with validation (reject malformed → user-facing error, never corrupt state).
- **CSV:** export loan schedule rows and chart-data series. (Import is JSON-only; CSV is export.)
- Download via Blob/`URL.createObjectURL`; no backend.

## Engine tests (minimal — per scope decision)
Focus on **math correctness**, skip formal UI tests:
- interest-engine: rate resolution across all three modes + boundaries.
- penalty-engine: each type + year bands.
- loan-engine: EMI & Equal Principal vs reference amortization; extra payment recalc (both modes);
  no negative balance; final principal == 0.
- metrics-engine: NPV/IRR vs textbook values; break-even crossover.
- scenario/investment: strategy generation + recommendation flip.

## Polish
- Empty states & input validation messages.
- Number formatting consistency (VND default, currency switch).
- Basic responsive layout; loading/hydration handled.
- Update `docs/` (codebase summary, architecture, code standards) per repo conventions.

## Future-extension note (§22)
Engine already pure & framework-free → reusable library. Keep types open for: multiple loans,
multiple banks, refinancing comparison, weekly/bi-weekly frequency, PWA, AI recommendations.
Don't build these now (YAGNI) — just don't close the door in the type design.

## Success criteria
- JSON round-trip (export → import) reproduces identical state.
- CSV opens cleanly in a spreadsheet.
- `npm run test` green; engine math verified.
- `npm run build` passes; docs updated.

## Todo
- [ ] JSON export + import (validated)
- [ ] CSV export (schedule + charts)
- [ ] engine unit tests (interest/penalty/loan/metrics/scenario)
- [ ] polish: empty states, validation, responsive
- [ ] update docs/
