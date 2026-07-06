# Phase 2 — Savings Domain Types + Term-Deposit & Early-Withdrawal Engines

## Context Links
- Domain research: `research/researcher-01-savings-withdrawal-domain.md` (§1, §2, §4)
- Red team: `reports/red-team-260706-1432-consolidated-findings.md` (F5, F7, F11, F14)
- PRD §23 (Savings Account, Early Withdrawal Rule)
- Overview & decisions: `plan.md`

## Overview
- **Priority:** P1 (foundation for §24–28)
- **Status:** completed
- **Description:** Create the new pure `src/lib/savings-engine/` library: domain
  types, term-deposit interest accrual (Actual/365 simple), and early-withdrawal
  recalculation (demand-rate, 4 rule kinds, partial withdrawal, auto-renew cost).
  Independent of P1.

## Red-team deltas folded in
- **F11 (High):** `taxWarning` is DELETED — PRD §23–28 never mentions tax; the 360k
  threshold + 30-day-month approximation contradicted the Actual/365 mandate. No tax
  code anywhere. At most a static one-line UI info note (P4), no engine function.
- **F14 (Medium):** `daysBetween` uses date-fns `differenceInCalendarDays` (integer,
  TZ-safe). `savings-day-count.ts` is NOT created — `simpleInterest` folds into
  `term-deposit-engine.ts`. Deposit-day EXCLUSIVE convention; `daysHeld ===
  fullTermDays ⇒ afterMaturity`; "today" enters as date-only ISO.
- **F7 (High):** withdrawal on/after maturity is zero-cost ONLY for non-auto-renew
  accounts; auto-renew past-maturity gets a simplified renewal-period cost + warning.
- **F5 (Critical):** `earlyWithdrawalResult` must NOT throw on withdraw-before-deposit
  (that is a legitimate future-dated planning state) — clamp `daysHeld` to ≥ 0 and let
  the optimizer (P3) mark the account `NOT_YET_DEPOSITED`. Throws reserved for true
  programmer error (e.g. non-numeric principal that already failed validation).

## Key Insights
- Interest is **simple**, Actual/365: `P × rate% × days/365`. NOT the loan engine's
  monthly-compounding math — keep it isolated.
- Early withdrawal (Circular 04/2022, Method A): withdrawn portion recalculated at the
  demand rate from inception; lost interest = `(termRate − demandRate) × Pw ×
  daysHeld/365`.
- Reuse `decimal-config`, `money`, `date` (incl. `toISODate`) from loan-engine leaf
  modules — never duplicate.

## Requirements
Functional:
1. `SavingsAccount`, `EarlyWithdrawalRule`, `CashRequirement`, result types (types.ts).
2. `daysBetween(startISO, endISO)` = `differenceInCalendarDays` (added to loan-engine
   `date.ts` since it is a generic date primitive, OR local re-export — see step 2).
3. `accruedInterest(account, asOfISO)` — simple interest to a date (deposit-exclusive,
   capped at maturity).
4. `maturityValue(account)` — principal + full-term interest.
5. `earlyWithdrawalResult(account, withdrawISO, amount?)` — `{ withdrawnCash,
   lostInterest, penalty, totalCost, remaining|null, afterMaturity, renewalWarning? }`
   honoring 4 rule kinds, partial withdrawal, and auto-renew past-maturity cost.
6. Barrel `index.ts`.

Non-functional: files < 200 lines; math tested against hand-computed fixtures;
Decimal throughout; ISO boundary; NO taxWarning; NO throw on temporal edge cases.

## Architecture
```
src/lib/savings-engine/
  types.ts                    # domain types (money=string, dates=ISO, rates=number %)
  term-deposit-engine.ts      # simpleInterest, accruedInterest, maturityValue
  early-withdrawal-engine.ts  # earlyWithdrawalResult, demand-rate recalc, 4 rules, auto-renew
  index.ts                    # PUBLIC BARREL
  term-deposit-engine.test.ts
  early-withdrawal-engine.test.ts
```
No `savings-day-count.ts` (F14). Dependency: `savings-engine` → loan-engine leaf
modules. `loan-engine` NEVER imports `savings-engine`.

## Types (draft — refine in types.ts)
```ts
export type InterestPayout = "at-maturity" | "monthly" | "quarterly";
export type EarlyWithdrawalRuleKind =
  | "lose-all-interest" | "demand-interest" | "fixed-penalty" | "custom";

export interface EarlyWithdrawalRule {
  kind: EarlyWithdrawalRuleKind;
  demandRate?: number;          // % p.a., default 0.2
  fixedPenaltyPercent?: number; // % of withdrawn principal (fixed-penalty)
  customLostInterest?: string;  // decimal string, absolute (custom) — non-linear ⇒ all-or-nothing in P3
}

export interface SavingsAccount {
  id: string; name?: string; bank?: string;
  principal: string;            // decimal string
  interestRate: number;         // % p.a. term rate
  depositDate: string;          // ISO
  maturityDate: string;         // ISO
  interestPayout: InterestPayout;
  autoRenew: boolean;
  earlyWithdrawalRule: EarlyWithdrawalRule;
}

export interface EarlyWithdrawalResult {
  withdrawnCash: string;   // realizable cash (clamped ≥ 0)
  lostInterest: string;
  penalty: string;
  totalCost: string;
  remaining: SavingsAccount | null; // partial: remaining deposit; full: null
  afterMaturity: boolean;
  renewalWarning?: string; // set when autoRenew past-maturity cost applied
}
```

## Related Code Files
**Create:**
- `src/lib/savings-engine/types.ts`
- `src/lib/savings-engine/term-deposit-engine.ts`
- `src/lib/savings-engine/early-withdrawal-engine.ts`
- `src/lib/savings-engine/index.ts`
- `src/lib/savings-engine/term-deposit-engine.test.ts`
- `src/lib/savings-engine/early-withdrawal-engine.test.ts`

**Modify:**
- `src/lib/loan-engine/date.ts` — add `daysBetween(startISO, endISO)` =
  `differenceInCalendarDays(parseDate(end), parseDate(start))` (generic primitive;
  export from loan-engine barrel). Small, pure, reused by savings-engine.

## Implementation Steps
1. **types.ts** — write the types above. Money = decimal string, dates = ISO, rates =
   number %. No tax fields. Types-only.
2. **daysBetween** — add to `src/lib/loan-engine/date.ts` using date-fns
   `differenceInCalendarDays` (already a dependency). Integer, TZ-safe. Export via the
   loan-engine barrel so savings-engine imports it from `@/lib/loan-engine`.
3. **term-deposit-engine.ts** —
   - `simpleInterest(principal: Decimal, ratePct: number, days: number): Decimal`
     = `principal × rate/100 × days/365`. Clamp `days` to ≥ 0.
   - `fullTermDays(account)` = `daysBetween(depositDate, maturityDate)`.
   - `accruedInterest(account, asOfISO)`: `days = min(daysBetween(deposit, asOf),
     fullTermDays)`, clamped ≥ 0 (deposit-exclusive); `simpleInterest(P, rate, days)`.
     Document that payout mode affects only the TIMING of cash, not total.
   - `maturityValue(account)`: `P + simpleInterest(P, rate, fullTermDays)`.
   - NO `taxWarning` (F11).
4. **early-withdrawal-engine.ts** — `earlyWithdrawalResult(account, withdrawISO, amountStr?)`:
   - `Pw` = partial amount (default full principal), clamped to `[0, principal]`.
   - `daysHeld = max(0, daysBetween(depositDate, withdrawISO))` (no throw on negative — F5).
   - **After maturity** (`withdrawISO >= maturityDate`, i.e. daysHeld ≥ fullTermDays):
     - non-auto-renew: `afterMaturity=true`, cost 0, `withdrawnCash = Pw +
       simpleInterest(Pw, termRate, fullTermDays)`.
     - **auto-renew (F7):** apply simplified renewal-period cost: treat the portion
       after maturity as a fresh same-rate term withdrawn early → `renewalDays =
       daysHeld − fullTermDays`; `renewalCost = simpleInterest(Pw, termRate −
       demandRate, renewalDays)`; set `lostInterest = renewalCost`, `renewalWarning =
       "Giả định tái tục cùng lãi suất; chi phí thực tế có thể cao hơn."` Not free.
   - **Before maturity**, by rule kind (Pw, daysHeld):
     - `lose-all-interest`: lostInterest = `simpleInterest(Pw, termRate, daysHeld)`;
       withdrawnCash = Pw; penalty 0.
     - `demand-interest`: demandRate default 0.2; demandInt = `simpleInterest(Pw,
       demandRate, daysHeld)`; withdrawnCash = Pw + demandInt; lostInterest =
       `simpleInterest(Pw, termRate, daysHeld)` − demandInt.
     - `fixed-penalty`: penalty = `Pw × fixedPenaltyPercent/100`; withdrawnCash = Pw +
       `simpleInterest(Pw, termRate, daysHeld)` − penalty; lostInterest = penalty
       (document this "principal + accrued − penalty" formula).
     - `custom`: lostInterest = `customLostInterest`; withdrawnCash = Pw −
       customLostInterest. (P3 treats custom as all-or-nothing.)
   - Clamp `withdrawnCash ≥ 0` (defense-in-depth vs bad custom values).
   - Partial: `remaining` = clone with `principal = P − Pw`, same rate/maturity; full
     ⇒ `remaining = null`.
   - `totalCost = lostInterest + penalty`. Serialize strings.
5. **index.ts** — barrel-export types + all functions. ONLY import surface.
6. **Tests** — hand-computed fixtures:
   - accruedInterest: 500M @ 6% for 90 days = 500M×0.06×90/365 ≈ 7,397,260.27.
   - maturityValue matches a 365-day term.
   - demand-interest withdrawal: lostInterest = (6−0.2)% × Pw × daysHeld/365.
   - **maturity boundary (F14):** `daysHeld === fullTermDays ⇒ afterMaturity === true`.
   - **auto-renew past-maturity (F7):** cost > 0 + `renewalWarning` set.
   - **before-deposit (F5):** withdrawISO < depositDate ⇒ daysHeld clamped 0, NO throw.
   - partial: remaining principal + maturity preserved.
   - custom with `customLostInterest > accrued` ⇒ withdrawnCash clamped ≥ 0.
7. Grep `savings-engine/` for `react`/`next` → empty. `npm run typecheck && npm run test`.

## Todo List
- [x] types.ts (no tax fields)
- [x] daysBetween — implemented LOCALLY in `term-deposit-engine.ts` instead of
      modifying `loan-engine/date.ts` (that file is owned by the parallel P1
      agent per orchestrator file-ownership rules; spec explicitly allowed the
      "local re-export" fallback). Uses date-fns `differenceInCalendarDays`
      directly + loan-engine's `parseDate` leaf helper (read-only import).
- [x] term-deposit-engine.ts (simpleInterest, accrued, maturity) — NO taxWarning
- [x] early-withdrawal-engine.ts (4 rules, partial, after-maturity, auto-renew cost, clamps, no throw)
- [x] index.ts barrel
- [x] term-deposit-engine.test.ts (+ maturity-boundary)
- [x] early-withdrawal-engine.test.ts (+ auto-renew, before-deposit, custom clamp)
- [x] purity grep + typecheck + test green

## Success Criteria
- All fixtures pass incl. maturity boundary, auto-renew cost, before-deposit no-throw.
- Partial withdrawal yields correct remaining account; withdrawnCash never negative.
- No `taxWarning` anywhere; no `savings-day-count.ts`.
- `savings-engine` has zero UI/framework imports.

## Risk Assessment
| Risk | L×I | Mitigation |
|------|-----|-----------|
| ms-diff day-count drift/DST (F14) | resolved | `differenceInCalendarDays` integer + date-only "today" |
| Throw on future-dated deposit crashes UI (F5) | resolved-here | Clamp daysHeld ≥ 0; optimizer marks NOT_YET_DEPOSITED (P3) |
| Fixed-penalty cash formula ambiguity across banks | M×M | Pick principal+accrued−penalty; document; explicit rule fields |
| Accidental loan-engine → savings-engine import (cycle) | L×H | Review gate; keep dependency one-directional |

## Security Considerations
Pure math library, no I/O, no secrets. Divide-by-zero guarded (principal 0 filtered by
P3). Negative/invalid custom values clamped rather than trusted. No throw on legitimate
temporal inputs (throws = programmer error only) so imported data can't DoS the render.

## Next Steps
Unblocks P3 (optimizer consumes earlyWithdrawalResult + maturityValue) and P4 (types).
