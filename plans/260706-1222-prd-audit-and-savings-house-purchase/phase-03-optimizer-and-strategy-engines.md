# Phase 3 — Optimizer + Strategy Comparison + Cash-Requirement + Financial-Impact Engines

## Context Links
- Domain research: `research/researcher-01-savings-withdrawal-domain.md` (§3, §5, §6)
- Red team: `reports/red-team-260706-1432-consolidated-findings.md` (F1, F6, F9, F12)
- PRD §24 (Cash Requirement Planner), §25 (Optimizer), §26 (Compare), §27 (Financial Impact math)
- Depends on: Phase 2 (term-deposit + early-withdrawal engines)

## Overview
- **Priority:** P1 (core optimization feature)
- **Status:** completed
- **Description:** Build the greedy withdrawal optimizer (§25), the 4-way strategy
  comparison (§26), the cash-requirement matcher (§24), AND the pure
  `computeFinancialImpact` engine (§27 math, moved here from the UI phase per F9). All
  pure functions consuming Phase 2's per-account cost math.

## Red-team deltas folded in
- **F1 (Critical):** withdrawable = rule-aware **net realizable cash**
  (`earlyWithdrawalResult(...).withdrawnCash`), NOT `principal + term-interest`. Greedy
  fills against net cash yielded; `take` capped at principal; accounts with
  `withdrawable ≤ 0` (incl. `NOT_YET_DEPOSITED`) filtered before descriptor build;
  fully-drained clones dropped between requirements. NaN guard: skip zero-principal
  accounts so `costPerUnit = 0/0` never occurs.
- **F5 (Critical, optimizer half):** `NOT_YET_DEPOSITED` is a first-class per-account
  status (depositDate > requiredDate ⇒ withdrawable 0) mirroring `INSUFFICIENT_FUNDS`.
- **F6 (High):** `custom`-rule accounts are **all-or-nothing** (non-linear absolute
  cost) — never partially withdrawn; their cost-per-unit uses full-principal cost.
  Document totalCost-scalar vs PRD §25 lexicographic priorities (we rank by scalar
  totalCost built from the priority order; note the deviation). Tests are
  **deterministic adversarial fixtures**, NOT randomized/property tests (no fast-check).
- **F12 (High):** Strategy C (`highest-penalty-last`) sorts by the **penalty/rule
  component** ascending (high-penalty accounts withdrawn LAST), distinct from D.
- **F9 (High):** `financial-impact.ts` lives HERE (pure engine), not in the UI phase.

## Requirements
Functional:
1. `optimizeWithdrawals(accounts, requiredAmount, requiredDate)` → plan with per-line
   withdrawal/cost/remaining + status `OK | INSUFFICIENT_FUNDS` (+ per-line
   `NOT_YET_DEPOSITED` exclusion) + shortfall.
2. `compareWithdrawalStrategies(...)` → 4 strategies (A earliest-maturity, B lowest-rate,
   C highest-penalty-last, D optimal) with lostInterest/penalty/totalCost; flag
   recommended (min totalCost among OK; tie → D).
3. `planCashRequirements(accounts, requirements[])` (§24) → sequential per-requirement
   plans, decrementing balances so no deposit is double-spent.
4. `computeFinancialImpact(config, params, plan)` (§27 math) — pure; see data flow.

Non-functional: deterministic ordering (Decimal `.cmp`, never `.toNumber()`); files
< 200 lines; tested incl. realizability, conservation, insufficient, C≠D, cash-rich.

## Architecture
```
src/lib/savings-engine/
  withdrawal-optimizer.ts     # descriptor, sort keys, greedy fill, 4 strategies
  cash-requirement-engine.ts  # sequential multi-requirement matcher
  financial-impact.ts         # computeFinancialImpact (imports loan-engine generateBaseline)
  (types.ts extended)         # WithdrawalPlan/Line/StrategyResult/RequirementPlan/FinancialImpact
  withdrawal-optimizer.test.ts
  cash-requirement-engine.test.ts
  financial-impact.test.ts
```
`financial-impact.ts` → loan-engine (`generateBaseline`). One-way, pure.

## Types (extend types.ts)
```ts
export type WithdrawalLineStatus = "withdrawn" | "not-yet-deposited";
export interface WithdrawalLine {
  accountId: string; withdrawAmount: string;   // net realizable cash contributed
  principalUsed: string;                        // principal consumed (≤ account principal)
  lostInterest: string; penalty: string;
  afterMaturity: boolean; renewalWarning?: string;
  remainingAfter: string;                       // remaining principal in that account
}
export type WithdrawalStatus = "OK" | "INSUFFICIENT_FUNDS";
export interface WithdrawalPlan {
  status: WithdrawalStatus; lines: WithdrawalLine[];
  excluded: { accountId: string; reason: "not-yet-deposited" | "no-cash" }[];
  totalWithdrawn: string; totalLostInterest: string; totalPenalty: string;
  totalCost: string; shortfall: string;         // "0" when OK
}
export type WithdrawalStrategyId =
  | "earliest-maturity" | "lowest-rate" | "highest-penalty-last" | "optimal";
export interface StrategyResult { id: WithdrawalStrategyId; label: string; plan: WithdrawalPlan; }
export interface StrategyComparison { strategies: StrategyResult[]; recommendedId: WithdrawalStrategyId; }
export interface RequirementPlan { requirementId: string; plan: WithdrawalPlan; }

export interface FinancialImpact {
  availableCash: string; downPaymentFunded: string; downPaymentShortfall: string;
  loanAmountNeeded: string; projectedMonthlyPayment: string; projectedTotalInterest: string;
  withdrawalCost: string; netWorth: string;
}
```

## §27 computeFinancialImpact — exact data flow
```
availableCash        = plan.totalWithdrawn
downPaymentFunded    = min(downPayment, availableCash)
downPaymentShortfall = max(0, downPayment − availableCash)
loanAmountNeeded     = max(0, purchasePrice − downPaymentFunded)
withdrawalCost       = plan.totalCost
```
Preview loan: temp `LoanConfig = {...config, amount: loanAmountNeeded}` →
`generateBaseline` → projectedMonthlyPayment (first row scheduledPayment),
projectedTotalInterest (totals). Pure — no store write. `netWorth = savingsRemaining
+ purchasePrice − loanAmountNeeded − withdrawalCost` (display helper; savingsRemaining
passed in or derived from remaining lines). All decimal strings; clamp negatives to 0.

## Related Code Files
**Create:**
- `src/lib/savings-engine/withdrawal-optimizer.ts`
- `src/lib/savings-engine/cash-requirement-engine.ts`
- `src/lib/savings-engine/financial-impact.ts`
- `src/lib/savings-engine/withdrawal-optimizer.test.ts`
- `src/lib/savings-engine/cash-requirement-engine.test.ts`
- `src/lib/savings-engine/financial-impact.test.ts`

**Modify:**
- `src/lib/savings-engine/types.ts` — add types above
- `src/lib/savings-engine/index.ts` — export new functions + `computeFinancialImpact`

## Implementation Steps
1. **Descriptor (F1).** Map each account → `{ account, withdrawable, principalCap,
   costPerUnit, penaltyComponent, isCustom }`:
   - If `depositDate > requiredDate`: push to `excluded` as `not-yet-deposited`, skip.
   - `matured = requiredDate ≥ maturityDate`.
   - `full = earlyWithdrawalResult(account, requiredDate, account.principal)`.
   - `withdrawable = full.withdrawnCash` (net realizable). If `≤ 0` → `excluded` `no-cash`.
   - `costPerUnit = full.totalCost / account.principal` (principal > 0 guaranteed by
     filter ⇒ no NaN). Clamp `≥ 0`.
   - `penaltyComponent = full.penalty` (for Strategy C).
   - `isCustom = rule.kind === "custom"` (all-or-nothing).
2. **Sort comparators (Decimal `.cmp`):**
   - `optimal`: costPerUnit ↑, maturity ↑, termRate ↑, principal ↑.
   - `earliest-maturity`: maturity ↑, costPerUnit ↑.
   - `lowest-rate`: termRate ↑, costPerUnit ↑.
   - `highest-penalty-last` (F12): penaltyComponent ↑, maturity ↑ (high-penalty last).
3. **Greedy fill** `runStrategy(descriptors, need, date, comparator)`: sort; iterate:
   - custom/all-or-nothing: take FULL principal (contributes `withdrawable`); surplus
     over remaining need is fine (indivisible).
   - divisible rules: net `remainingNeed` cash needs principal `Pw = remainingNeed ×
     principal / withdrawable`, capped at `principal` (withdrawnCash linear in Pw for
     these rules). Recompute exact line via `earlyWithdrawalResult(account, date, Pw)`.
   - Push `WithdrawalLine` (withdrawAmount = line.withdrawnCash, principalUsed = Pw,
     costs, remainingAfter). Decrement `need` by `line.withdrawnCash`. Stop when ≤ 0.
   - `need > 0` after all ⇒ `status = INSUFFICIENT_FUNDS`, `shortfall = need`.
   - Aggregate totals. **Test asserts** `sum(lines.withdrawnCash) ≥ requiredAmount`
     when OK, under every rule kind.
4. **optimizeWithdrawals** = `runStrategy(..., optimalComparator)`.
5. **compareWithdrawalStrategies** = run all 4; `recommendedId` = min `totalCost` among
   OK (tie → optimal). All insufficient ⇒ smallest shortfall then smallest cost.
6. **cash-requirement-engine.ts** — `planCashRequirements(accounts, requirements)`:
   sort requirements by requiredDate ↑; clone balances; per requirement run
   `optimizeWithdrawals` against current balances, record `RequirementPlan`, replace
   each touched account with its `remaining` (drop when null/drained). Return plans +
   `unmetRequirements`.
7. **financial-impact.ts** — implement `computeFinancialImpact` per the data flow.
   Import `generateBaseline` from `@/lib/loan-engine`. Clamp negatives. Pure.
8. **Tests — deterministic adversarial fixtures (F6):**
   - **§25 corrected fixture:** A 500M (mat 20 Jul), B 400M (mat 10 Aug), C 700M (mat
     next Jan), need 1.2B before 15 Aug. A+B matured (zero cost), 300M principal from C
     early. Assert only C incurs cost AND `sum(withdrawnCash) ≥ 1.2B` (net-cash based).
   - **Realizability:** each rule kind, OK plan ⇒ `sum(withdrawnCash) ≥ need`.
   - **Zero-principal / NOT_YET_DEPOSITED:** excluded, no NaN, deterministic order.
   - **Insufficient:** need > total realizable ⇒ status + shortfall.
   - **Equal-cost tie:** near-maturity chosen.
   - **fixed-penalty mix + custom all-or-nothing:** custom account whole or not at all.
   - **Strategy C ≠ D (F12):** low-penalty account with high lost interest ⇒ orderings
     differ.
   - **Cash requirements:** two requirements never double-spend one deposit.
   - **financial-impact:** purchasePrice 3B, downPayment 1.5B, plan totalWithdrawn 1.2B
     ⇒ funded 1.2B, shortfall 300M, loanAmountNeeded 1.8B; projectedMonthlyPayment
     matches a direct 1.8B `generateBaseline`.
9. `npm run typecheck && npm run test`; purity grep (financial-impact may import
   loan-engine barrel — allowed; still no react/next).

## Todo List
- [x] Descriptor: rule-aware withdrawable + NOT_YET_DEPOSITED/no-cash exclusion + NaN guard (F1/F5)
- [x] 4 comparators incl. penalty-component Strategy C (F12)
- [x] runStrategy greedy fill (linear solve + custom all-or-nothing) (F6)
- [x] optimizeWithdrawals + compareWithdrawalStrategies
- [x] cash-requirement-engine sequential matcher (no double-spend)
- [x] financial-impact.ts computeFinancialImpact (F9)
- [x] index.ts exports
- [x] deterministic adversarial test fixtures (realizability + conservation + C≠D)
- [x] typecheck / test / purity green

## Success Criteria
- Corrected §25 fixture: `sum(withdrawnCash) ≥ requiredAmount`; only C costs.
- `optimal` totalCost ≤ every other strategy on deterministic fixtures; C ≠ D on the
  penalty fixture.
- No NaN in sorts; NOT_YET_DEPOSITED accounts excluded gracefully.
- Multi-requirement planning never over-withdraws an account.
- financial-impact matches a direct baseline recompute.

## Risk Assessment
| Risk | L×I | Mitigation |
|------|-----|-----------|
| Non-linear custom rule breaks greedy (F6) | resolved | custom = all-or-nothing; documented |
| costPerUnit NaN/negative → bad sort (F1) | resolved | zero-principal filtered; clamp ≥ 0; Decimal.cmp |
| Sequential requirement order affects feasibility | M×M | earliest-date-first documented; alternatives OUT |
| Solved Pw rounding overshoots/undershoots need | L×M | recompute exact line via earlyWithdrawalResult; realizability test |

## Security Considerations
Pure; no I/O. Clamp negative/zero required amounts (empty OK plan). Account clones so
requirement pass never mutates caller input. costPerUnit/withdrawnCash clamped ≥ 0 so a
malicious negative `customLostInterest` cannot make the optimizer recommend phantom
money (defense-in-depth with P4 validation).

## Next Steps
Unblocks P4 (derived hook + §27 UI use optimizer + computeFinancialImpact) and P5
(house planner reuses optimizer + computeFinancialImpact).
