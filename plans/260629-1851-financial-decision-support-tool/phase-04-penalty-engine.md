# Phase 04 — Penalty Engine

**Priority:** High · **Status:** not-started · **Depends on:** 02

## Overview
Compute the prepayment penalty for an early repayment, supporting three penalty types and
year-banded rules (PRD §7).

## Key insight
Penalty depends on the **loan year** the repayment falls in (Year 1, 2, 3, 4+), the penalty
type, and the amounts involved. The loan year = `floor(monthsBetween(startDate, repaymentDate)/12) + 1`.

## Requirements
Penalty types (all supported):
- `percent-of-extra` → `extraAmount * rate%`
- `percent-of-remaining` → `remainingPrincipal * rate%`
- `fixed-fee` → flat `value`
Year bands: `PenaltyRule[]` like `{fromYear:1,value:2}, {fromYear:2,value:1.5}, {fromYear:4,value:0}`.
Resolve the rule whose band contains the repayment's loan year (open-ended last band = "Year 4+").

## API
```ts
computePenalty(
  penalty: PenaltyConfig,
  loanYear: number,
  extraAmount: Decimal,
  remainingPrincipal: Decimal,
): Decimal
resolvePenaltyRate(rules: PenaltyRule[], loanYear: number): number
```

## Edge cases
- No matching rule → 0 penalty.
- Year beyond last band → use open-ended last rule (0% in the PRD example).
- Penalty never exceeds the extra amount for `percent-of-extra`; for `percent-of-remaining`,
  it can — that's intended (the math; UI may warn).

## Success criteria
- Unit tests cover each type and each year band incl. the "Year 4+ = 0%" boundary.

## Todo
- [ ] resolvePenaltyRate (banded lookup)
- [ ] computePenalty (3 types)
- [ ] unit tests per type + band boundaries
