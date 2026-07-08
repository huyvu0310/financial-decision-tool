---
name: project-review-conventions
description: Review gates and domain conventions for financial-decision-tool (savings/loan engines, persistence, CSV)
metadata:
  type: project
---

Key review gates for this repo (established plan 260706-1222, red-team hardened):

- One-way dependency gate: `src/lib/savings-engine/` may import `loan-engine`; loan-engine must NEVER import savings-engine. No lint rule — verify by grep on every review.
- Money = decimal STRINGS on the wire, Decimal internally (`toDec` silently coerces invalid → 0, so import validators must reject bad decimal strings, never rely on toDec).
- `parseDate` THROWS on invalid ISO by design (F4). Safe only with 4 layers: import validators (`isIsoDate` in json-state.ts), rehydrate normalizer (`normalize-persisted-state.ts`), `app/error.tsx` boundary, lenient display formatters ("—"). Any NEW persisted date field must be added to BOTH validator and normalizer — found gap in scenario strategy dates (2026-07-06 review).
- Persist key is literally `fdp-state-v1` and must never be renamed; only `version` bumps (currently 3). Normalizer runs on both `migrate` and `onRehydrateStorage`.
- F10 caps: termYears ≤ 50, horizonMonths ≤ 600, accounts ≤ 100, requirements ≤ 50, amounts 0…1e15 (`MAX_AMOUNT`). DoS vector = unbounded loop counts persisted → freeze on every reload (error boundary cannot catch hangs).
- Derived hooks pattern (F5): engine calls in useMemo must be try/catch returning error state, never throw in render (see use-derived-savings.ts). useDerivedLoan does NOT follow this — engine inputs there rely on validators.
- CSV: single shared escaper in csv-export.ts (OWASP `'` prefix). 2026-07-06 review verdict: strictly-numeric cells (`^-?\d+(\.\d+)?$`) should be exempt from the prefix.
- Red-team pin file: plans/260706-1222-prd-audit-and-savings-house-purchase/reports/red-team-260706-1432-consolidated-findings.md (15 accepted findings F1–F15; reviews must spot-check compliance).

**Why:** these gates were pinned after a 4-reviewer red-team session; regressions here were the project's Critical class.
**How to apply:** on any review touching engines, persistence, io, or forms, walk this list before writing the report.
