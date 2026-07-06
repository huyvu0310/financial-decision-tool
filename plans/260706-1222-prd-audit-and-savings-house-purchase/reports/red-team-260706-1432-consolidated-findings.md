# Red Team Review — Consolidated Findings (2026-07-06)

4 hostile reviewers (Security Adversary, Failure Mode Analyst, Assumption Destroyer, Scope & Complexity Critic). 34 raw findings → 15 after dedup. All 15 ACCEPTED by user ("apply all"). Several were independently found by 2–3 reviewers (marked ×N). Reviewers verified claims against actual source.

## CRITICAL

### 1. Optimizer fills against unrealizable cash (×2 + NaN sub-finding)
P3 step 1 defines `withdrawable = principal + accruedInterest(term rate)` for unmatured accounts, but actual early-withdrawal cash = Pw (lose-all-interest) or Pw + demand interest. Greedy decrements `need` by `take = min(withdrawable, remainingNeed)` — counts forfeited interest as spendable. `take` can exceed principal, violating P2's own contract (`amount ≤ principal`). Zero-principal/fully-drained accounts → `costPerUnit = 0/0` = NaN → non-deterministic sort.
**Fix:** withdrawable for unmatured = rule-aware `earlyWithdrawalResult(account, date, fullPrincipal).withdrawnCash`; greedy fills against net cash yielded (solve/iterate for Pw needed to net target); cap take at principal; filter accounts with withdrawable ≤ 0 before descriptor construction and drop fully-drained clones between requirements. Tests: `sum(lines[].withdrawnCash) ≥ requiredAmount` under every rule kind; zero-principal fixture; fix §25 fixture expectations to match.

### 2. House-planner ledger omits withdrawal proceeds + double-counts withdrawn deposits (×3)
P6 step 2 inflows = salary/bonus/maturities/interest — withdrawal proceeds absent while down payment is an outflow → every savings-funded plan shows massive purchase-month deficit (`feasible=false` for the core scenario). And withdrawn accounts stay in `accounts` → their full `maturityValue` phantom-credits later (net worth inflated). Loan-schedule/cash-flow month alignment (t0) unspecified.
**Fix:** apply withdrawalPlan → post-withdrawal account set (per-line `remaining`) BEFORE building timeline; credit `withdrawnCash` as explicit purchase-month inflow; define t0 alignment (cash-flow month 1 vs purchaseDate vs loan row 1). Tests: conservation-of-cash identity at purchase month; partially-withdrawn account matures within horizon → inflow = maturityValue of remaining principal only.

### 3. Persist versioning collision P4-v2 / P6-v2 (×2, + store ambiguity ×1)
P4 ships version 2 (savingsAccounts, cashRequirements); P6 adds housePlan still under version 2 → users hydrated between P4 and P6 never migrate → `housePlan === undefined` → TypeError on load. Storage key is literally `fdp-state-v1` (use-loan-store.ts:108) — "bump version" must NOT rename the key (orphans all data). P6→P7 gap: P6 exports housePlan but validateHousePlan deferred to P7 → import silently drops it. phase-06 file list creates `use-house-plan.ts` while step 5 rejects it.
**Fix:** P6 bumps persist `version: 3` with its own migrate step (or idempotent per-field `??=` normalizer via `merge` applied on every hydrate); key name stays `fdp-state-v1` — state this explicitly. Move `validateHousePlan` + default-when-absent into P6. Delete `use-house-plan.ts` from Create list — housePlan is a slice of the existing store, stated once. Remove speculative second-store risk row. Tests: v1-fixture and v2-without-housePlan-fixture rehydration.

### 4. parseDate-throws built on false premise → persistent crash loop (×3)
plan.md claims "Import validation already guards user data" — FALSE: json-state.ts:45,66 check `isStr` only, not ISO validity. Zustand rehydrate bypasses validation entirely (`migrate: p => p`). No error boundary exists in src/app/. After P1's throw change, one malformed date in localStorage (or imported "template" JSON) = white-screen on every reload; formatDate/formatMonthYear/addMonthsISO funnel through parseDate in dozens of render paths. The "try/catch at derived boundary" mitigation exists only in the risk table — no step, no todo.
**Fix (all as numbered P1 steps + todos):** (a) ISO-validity checks (`isValid(parseISO(x))`) in validateConfig/validateExtras and all new-slice validators; (b) validate/coerce persisted date fields in migrate/onRehydrateStorage (coerce-or-drop + user-visible notice); (c) error boundary (error.tsx or derived-boundary try/catch) with "reset state" path; (d) display formatters stay lenient (return "—" on invalid) while engine parseDate throws.

### 5. Negative-days throw crashes Savings tab on legitimate input (×2)
P2 decides withdraw-before-deposit throws; P3 computes earlyWithdrawalResult for EVERY account; P4's useDerivedSavings calls planCashRequirements in useMemo with no error handling; P4 forms specify zero temporal validation. Future-dated deposit (legit planning move) or past requirement date → throw in render → Savings tab (incl. the CRUD UI needed to fix it) dead on every reload. Also 1-line DoS via imported JSON (`depositDate: "2099-01-01"`).
**Fix:** optimizer marks accounts with depositDate > requiredDate as first-class `NOT_YET_DEPOSITED` status (withdrawable 0) mirroring INSUFFICIENT_FUNDS design + test; P4 forms enforce `maturityDate > depositDate` and warn on past requiredDate; useDerivedSavings wraps engine calls in try/catch returning error state UI renders as fixable message identifying the offending record. Throws reserved for programmer error only.

## HIGH

### 6. Greedy not optimal for `custom` rule; PRD §25 lexicographic priorities collapsed; property-test infra creep
`custom` lostInterest is a FIXED absolute amount — not linear; per-unit ranking at full principal misprices partials (knapsack territory). plan.md's "provably sufficient" claim is false for custom rules. PRD §25 states priorities lexicographically; plan collapses into one totalCost scalar. Also: "randomized fixtures"/property tests promised with no fast-check dependency → unseeded flaky tests.
**Fix:** recompute cost at marginal take (call earlyWithdrawalResult with candidate partial before ranking) OR treat custom-rule accounts as all-or-nothing — decide and document; document totalCost-scalar vs lexicographic decision against PRD §25. Replace randomized/property-test language with 3–4 deterministic adversarial fixtures (equal-cost tie, fixed-penalty mix, custom-rule mispricing case, all-matured, single-account exact fill).

### 7. Auto-renew past-maturity scored as free money
"Withdrawal on/after maturity = zero cost" applied unconditionally incl. autoRenew accounts — optimizer preferentially raids exactly the accounts that rolled into a new term; research §4.3 provides the renewal-cost formula the plan discards; §28's "January: Renew remaining deposits" action can never be generated.
**Fix (minimum viable honesty):** when `autoRenew && requiredDate > maturityDate`, apply simplified renewal-period cost (research §4.3, same-rate assumption) OR per-line warning "assumes no auto-renewal — actual cost may be higher" in WithdrawalLine. Silence not allowed.

### 8. House planner ignores currentCash + pre-purchase bonus before breaking deposits
P6 step 3 runs `optimizeWithdrawals(accounts, downPayment, purchaseDate)` for the FULL down payment — violates PRD §25 Priority 1 (cash-rich user gets deposits broken unnecessarily, or false INSUFFICIENT_FUNDS).
**Fix:** `amountFromSavings = max(0, downPayment − projectedCashAtPurchase)` where projected cash = currentCash + pre-purchase net monthly surplus + pre-purchase bonus (pre-pass of the cash-flow builder up to purchase month). Test: cash-rich fixture asserting zero withdrawals.

### 9. Phase structure unsound: P5∥P6 false disjointness; hidden P6→P5 dep; P4/P5 manufactured seam; §27/§28 duplicated inputs (×3)
P5 and P6 both modify page.tsx + savings-engine barrel; P6 Key Insights "reuses computeFinancialImpact" — created in P5 (undeclared dependency, plan.md says P6 deps = 3,4). P4/P5 split = same Savings tab, both edit page.tsx + use-derived-savings.ts, own risk rows managing self-inflicted seam, "run P5 after P4" mitigation proves no parallelism. §27 panel holds purchasePrice/downPayment as unpersisted local inputs while §28 persists the same fields and re-derives funding math INLINE despite claiming reuse.
**Fix:** (a) move `financial-impact.ts` / `computeFinancialImpact` into P3 (pure engine, belongs there); (b) merge P4+P5 into single "savings store + full §23–27 UI" phase (~10h, same total) — renumber remaining phases; (c) §27 panel reads purchasePrice/downPayment from the persisted housePlan slice (single source); house-purchase-engine MUST call computeFinancialImpact as an explicit implementation step; (d) bind the §27 panel to an explicit requirement/plan linkage (down-payment requirement), not "currently selected plan". True parallelism preserved: (merged savings phase) ∥ P6 engine work.

### 10. I/O hardening: CSV formula injection + unbounded/domain-invalid inputs (×3 merged)
(a) P7 newly exports user-controlled text (account name/bank, requirement purpose, action strings) — existing toCsv escapes quotes/commas only; `=HYPERLINK(...)`/`=cmd|...` names execute in Excel/Sheets. (b) No upper bounds anywhere: `termYears: 1e12` / `horizonMonths: 1e9` / 10k accounts pass validation, persist, freeze tab on every reload. (c) Validators shape-only: negative principal, `interestRate: 9999`, `fixedPenaltyPercent: 500`, `customLostInterest` > term interest, `maturityDate < depositDate`, non-numeric decimal strings (`"abc"` passes isStr → Decimal throws) — negative `customLostInterest` makes costPerUnit negative → optimizer recommends phantom money → §27 Apply writes garbage into config.amount.
**Fix:** OWASP CSV-injection mitigation in shared toCsv escaper (prefix `'` for cells starting `=`, `+`, `-`, `@`, tab, CR) + hostile-name test. Concrete caps in validators + forms: termYears ≤ 50, horizonMonths ≤ 600, accounts ≤ 100, requirements ≤ 50, amounts 0…1e15 — reject on import, clamp in UI. Domain-aware validators: decimal-string parseability, non-negative principal/amount, rate 0–100, depositDate < maturityDate, customLostInterest ≤ expected term interest, fixedPenaltyPercent ≤ 100. Engine defense-in-depth: clamp withdrawnCash ≥ 0, costPerUnit ≥ 0.

### 11. taxWarning is gold plating — DELETE
PRD §23–28 contains zero mention of tax. Plan invents hardcoded 360,000 VND threshold, engine fn, 30-day-month approximation (inconsistent with its own Actual/365 mandate), hook plumbing, UI badges, boundary tests across P2+P4.
**Fix:** delete taxWarning from engine, hook, UI, tests, and the plan.md decision. At most a static one-line info note in UI.

### 12. Strategy C ≈ Strategy D
`highest-penalty-last` sorted by costPerUnit ↑, maturity ↑ — identical primary+secondary keys to `optimal`; §26 table renders identical rows C/D for virtually every portfolio. PRD §26's Strategy C means penalty-component ordering.
**Fix:** sort Strategy C by per-account penalty/rule component ascending (withdraw high-penalty last), tie-break maturity. Test asserting C ≠ D on fixture where low-penalty account has high lost interest.

## MEDIUM

### 13. §18 inflation "fix" is a decision no-op (×3)
Symmetric divisor on both net-worth figures can never change ranking — plan's own text admits it, then claims the audit gap closed. Engine change + fixture churn for zero decision effect; user slides inflation 0→15%, recommendation never reacts.
**Fix:** presentation-layer real-terms only: divide in the display path (or returned display strings), no comparison-logic change, no fixture churn; explicit UI label "inflation adjusts displayed real values; does not change the recommendation". State plainly in phase file this is a presentation fix. Per-side asymmetric modeling stays OUT (documented).

### 14. Day-count spec gaps (×2)
Hand-rolled ms-diff/86_400_000 with no floor/round rule; DST timezones → fractional days; "as of today" accrual with time-of-day → values drift within a day, untestable; deposit-day inclusive/exclusive convention unpinned (±1 day on every figure); maturity-day boundary ambiguous.
**Fix:** `daysBetween` = date-fns `differenceInCalendarDays` (integer, TZ-safe); fold savings-day-count.ts's remaining simpleInterest helper into term-deposit-engine.ts and delete the module; "today" derived as date-only ISO (`toISODate(new Date())`) before entering engine; document deposit-day-exclusive convention; boundary test `daysHeld === fullTermDays ⇒ afterMaturity`.

### 15. Phase 5/6 spec gaps bundle
(a) PRD §28 input "Investment Portfolio" silently dropped while DoD claims full §23–28 — add as simple appreciating balance in HousePlanInputs (flows into net worth), or if truly cut it must be in the explicit OUT list (HOLD SCOPE ⇒ prefer add). (b) "October: use bonus for early repayment" action emitted but bonus never wired into generateSchedule as EarlyRepayment — fabricated advice; wire it or drop the action. (c) Mortgage LoanConfig construction underspecified — specify full mapping: `interest = {type:"fixed", fixedRate}`, `penalty` = documented no-penalty default (or reuse store's config.penalty — pick one), `recalcMode` pinned, currency VND; test pinning defaults. (d) §27 "Apply to loan" is destructive write with volatile undo — persist pre-apply amount (or confirm dialog old→new) + staleness indicator when source plan changes after apply.

## Disposition summary
| # | Finding | Severity | Disposition |
|---|---------|----------|-------------|
| 1 | Optimizer unrealizable cash + NaN | Critical | Accept |
| 2 | House ledger proceeds/double-count | Critical | Accept |
| 3 | Persist versioning collision | Critical | Accept |
| 4 | parseDate crash loop | Critical | Accept |
| 5 | Savings-tab crash on temporal input | Critical | Accept |
| 6 | Custom-rule greedy + priorities + test infra | High | Accept |
| 7 | Auto-renew free money | High | Accept |
| 8 | currentCash/bonus ignored | High | Accept |
| 9 | Phase structure (merge P4+P5, move financial-impact→P3, §27/§28 unification) | High | Accept |
| 10 | I/O hardening (CSV injection, bounds, domain validation) | High | Accept |
| 11 | taxWarning gold plating — delete | High | Accept |
| 12 | Strategy C ≈ D | High | Accept |
| 13 | §18 inflation no-op → presentation fix | Medium | Accept |
| 14 | Day-count spec | Medium | Accept |
| 15 | P5/P6 spec gaps (investment portfolio, bonus wiring, LoanConfig mapping, apply undo) | Medium | Accept |
