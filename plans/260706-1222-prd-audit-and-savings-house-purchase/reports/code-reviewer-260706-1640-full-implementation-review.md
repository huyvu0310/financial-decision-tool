# Code Review — Full Implementation of Plan 260706-1222 (Phases 1–6)

**Scope:** all working-tree changes vs HEAD on `feat/financial-decision-tool` (52 modified files + ~30 untracked; ~2,255 insertions). Pipeline confirmed green locally: vitest 158/158 pass.
**Focus:** financial-math correctness, 15 red-team pin compliance, store/persistence, security (XSS / CSV injection / localStorage tampering), CSV `'`-prefix adjudication.

---

## Overall Assessment

High-quality implementation. The savings engine is genuinely pure (verified: zero react/next imports; loan-engine never imports savings-engine — one-way dep holds). Money discipline (decimal strings on the wire, Decimal internally) is consistent. The hard red-team fixes — F1 realizable-cash optimizer, F2 conservation-of-cash ledger, F3 v3-persist-under-stable-key, F4 four-layer date safety, F8 cash-first pre-pass — are all implemented and covered by real adversarial tests (per-row conservation identity in `house-purchase-engine.test.ts:122-135` is exemplary). Remaining issues are two High plan-pin gaps (both in the import/rehydrate trust boundary), one Medium math-frame bug in the §17 fix, and a handful of Medium display/semantic issues.

**Score: 7.5 / 10** — engine core is 9/10; the trust-boundary gaps and §17 frame mismatch pull it down.

**Verdict: APPROVE_WITH_FIXES** (fix H-1, H-2, M-1 before merge; M-2/M-3/M-4 strongly recommended; Lows at discretion).

---

## HIGH

### H-1. F10 pin violated for the LOAN config: no `termYears ≤ 50` / amount bounds on import, form, or rehydrate → persisted UI freeze (DoS)
Plan pin (plan.md decisions, F10): *"termYears ≤ 50 … monetary amounts 0…1e15. Enforced in validators (reject on import) + forms (clamp)…"*. This was implemented for every **savings/house** field but **not for the loan config itself**:

- `src/lib/io/json-state.ts:72` — `config.amount` checked with `isStr` only (not `isBoundedDecimalString(0, MAX_AMOUNT)` like every other amount).
- `src/lib/io/json-state.ts:76-78` — `termYears` checked only `> 0`; no upper cap (contrast `mortgage.termYears` which IS capped 1–50 at json-state.ts:265).
- `src/components/config/loan-config-form.tsx:38-46` — `commitTerm` accepts any positive int; no `clampNumber(n, 1, 50)`.
- `src/store/normalize-persisted-state.ts` — no termYears/amount guard on rehydrate either.

**Failure scenario:** import a "template" JSON with `config: { termYears: 1e9, ... }` (passes validation) → it persists → `generateSchedule` loops `termYears*12` iterations of Decimal math inside `useDerivedLoan`'s `useMemo` → main thread hangs. The `error.tsx` boundary cannot catch a *hang* (nothing throws), and because the value is persisted, the tab freezes on **every** reload; the in-app reset button is unreachable. This is the exact red-team F10(b) scenario, which the plan claims closed. Same via localStorage tampering.

**Fix (minimal):** in `validateConfig`: `termYears` → `isBoundedNumber(v, 1, 50)`, `amount` → `isBoundedDecimalString(v, 0, MAX_AMOUNT)`; in `loan-config-form.tsx` clamp with `clampNumber(n, 1, 50)`; add the same two guards (coerce-or-clamp) in `normalizePersistedState`. Optionally bound `investmentParams` numerics (currently `isObject` only — not a freeze vector since investment loops are bounded by `schedule.rows.length`, but they render into UI unvalidated).

### H-2. F4 pin gap: scenario strategy dates are never ISO-validated (import or rehydrate) → persistent error-boundary loop
The F4 decision requires *"ISO-validity checks in every import validator"* and *"coerce-or-drop of persisted date fields on rehydrate"*. Two date carriers were missed:

- `src/lib/io/json-state.ts:105-117` — `validateScenarios` checks only `id`/`name`/`strategy.type`. `strategy.repayments[].date` (bonus strategy) is not validated.
- `src/store/normalize-persisted-state.ts` — normalizes `config.startDate`, `extras`, `savingsAccounts`, `cashRequirements`, `housePlan` dates, but passes `scenarios` through untouched (line 96).
- Downstream: `buildRepayments` bonus case (`scenario-engine.ts`) filters only `r.date` truthy → `groupExtrasByMonth` → `parseDate("garbage")` **throws** (`date.ts` — by design, F4) → `compareScenarios` in `scenario-comparison-table.tsx:29` runs in `useMemo` with **no try/catch** (unlike the savings hooks which honor the F5 error-state pattern).

**Failure scenario:** imported JSON (or tampered localStorage) containing `{strategy:{type:"bonus", repayments:[{id:"x", date:"31/12/2026", amount:"1"}]}}` passes import, persists, and crashes the Scenarios render on every load. The error boundary catches it (no white screen — layer (c) works), but the only recovery it offers is nuking ALL persisted data. F4's layers (a) and (b) explicitly promised this class couldn't reach layer (c).

**Fix (minimal):** validate `strategy.repayments[].date` with `isIsoDate` (and `amount` with `isDecimalString`) in `validateScenarios`; drop bad repayment rows in `normalizePersistedState`. Alternatively (defense-in-depth) also skip non-ISO dates in `buildRepayments`' bonus filter.

---

## MEDIUM

### M-1. §17 penalty-period fix compares months in two different reference frames → over-flags "NOT recommended"
`src/lib/loan-engine/recommendation-engine.ts:65-79`: `be.months` (from `metrics-engine.ts:144-178`) is an **absolute month index from loan start** (cumulative interest-saved crossing penalty at row `i` → `i+1`). `remainingPenaltyMonths` is measured **from the first extra's payment date** to the penalty-band end. Comparing `be.months > remainingPenaltyMonths` mixes origins and is biased by exactly the first-extra month.

**Failure scenario:** penalty band ends year 2 (month 24); extra at month 20; break-even 3 months after the extra (absolute month 23). Intended check: 3 ≤ 4 remaining penalty months → prepaying is fine. Actual check: `23 > 4` → recommendation flipped to "KHÔNG nên trả nợ trước hạn" incorrectly. The bug always errs toward *not recommending* (conservative direction, no money lost), and shrinks to ~0 when the extra is in month 1 — which is why the existing test fixture passes.

**Fix:** compare in the same frame, e.g. `const beFromExtra = be.months - monthsBetween(config.startDate, firstExtraRow.paymentDate); if (beFromExtra > remainingPenaltyMonths) …` (or convert both to absolute dates). Add a late-extra fixture.

### M-2. CSV `'`-prefix adjudication (the specific concern): exempt strictly-numeric cells — the uniform prefix is wrong for money columns
`src/lib/io/csv-export.ts` (`FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/` applied to every cell). The in-code comment argues a *type-based* carve-out is unreliable — true, but the correct exemption is **content-based**, and it is airtight: a string matching `^-?\d+(\.\d+)?$` cannot be a formula, DDE payload, or anything Excel/Sheets will execute (any `=cmd|…`, `-2+3+cmd…`, `@SUM(…)` payload fails the regex). Meanwhile the current behavior damages exactly the highest-value export: every negative `closing`/`netWorth` in `housePlanCashflowToCsv` — i.e., **the deficit rows the §28 feature exists to surface** — exports as `'-5000000`, a text cell that silently drops out of `SUM()`/charts and can flip a spreadsheet-side deficit analysis to look positive. `withdrawalPlanToCsv`/`scenariosToCsv` money columns are affected the same way.

**Verdict: not acceptable as-is — apply the numeric exemption.** Minimal fix (one line, keeps the single shared escaper):

```ts
const SAFE_NUMERIC_RE = /^-?\d+(\.\d+)?$/;
const guarded = FORMULA_TRIGGER_RE.test(s) && !SAFE_NUMERIC_RE.test(s) ? `'${s}` : s;
```

Update the two assertions in `savings-csv-export.test.ts` (~line 118-123) that currently pin `'-1`, and add a `-2+2`-style hostile pseudo-number case proving the guard still fires.

### M-3. House ledger credits auto-renew accounts' maturity value as CASH — contradicts its own recommended action and can hide deficits
`src/lib/savings-engine/house-purchase-cashflow.ts:110-119`: at `maturityMonth === month`, `depositMaturities` credits `maturityValue(account)` into the cash ledger for **every** account, including `autoRenew: true` ones. But `buildActions` (`house-purchase-engine.ts:140-143`) tells the user the same account *"đáo hạn và tự động tái tục"* (rolls over — no cash arrives). F7 fixed the withdrawal-cost side but the ledger still books auto-renew maturities as liquid inflow.

**Failure scenario:** household with a large auto-renew deposit maturing month 5 and chronic monthly deficits from month 5 on: phantom cash inflow masks the deficits → `isDeficit` false → `feasible: true` for a plan that is actually cash-starved. This overstatement is in the *unsafe* direction (unlike most other approximations here, which are conservative).

**Fix:** in the maturity branch, when `account.autoRenew`, do not credit cash; keep the balance in `heldPrincipal` (roll principal — or principal+interest — forward as a still-held deposit) so net worth stays right and liquidity stays honest.

### M-4. §27 panel net worth ignores untouched accounts (and overshoot cash)
`src/lib/savings-engine/financial-impact.ts:15-17`: `deriveSavingsRemaining` sums only `plan.lines[].remainingAfter`. The §27 hook (`use-derived-savings.ts:128-132`) calls `computeFinancialImpact` **without** `params.savingsRemaining`, so any account the optimizer never touched contributes 0 to `netWorth` — a user with 5 deposits where the plan touches 1 sees "Tài sản ròng ước tính" missing 4 accounts' principal. Also, when a custom all-or-nothing line overshoots the need, the excess withdrawn cash (`availableCash − downPaymentFunded`) vanishes from `netWorth`. The house-engine path is NOT affected (it passes an explicit post-withdrawal sum, `house-purchase-engine.ts:176-181`).

**Fix:** in `useDerivedSavings`, pass `savingsRemaining` = Σ untouched accounts' principal + Σ `remainingAfter` (mirror `applyPlan`'s logic); optionally add `max(0, availableCash − downPaymentFunded)` back into `netWorth` in the engine.

---

## LOW

- **L-1. F8 pre-pass approximations** (`house-purchase-engine.ts:49-64`): (a) `clampedSurplus` zeroes negative monthly surpluses, so for a deficit-running household projected cash **overstates** reality → under-withdrawal → avoidable purchase-month deficit flag (visible, not silent); (b) pre-purchase deposit maturities/interest payouts aren't counted → possible unnecessary withdrawals (conservative). Both match the pinned F8 formula ("currentCash + pre-purchase net monthly surplus + bonus"), so this is a documented-behavior note, not a compliance failure.
- **L-2. Negative renewal cost when `demandRate > interestRate`** (`early-withdrawal-engine.ts:99`): `simpleInterest(Pw, rate − demand, days)` can be negative → per-line `lostInterest` renders negative. Descriptor-level `costPerUnit`/`penaltyComponent` are clamped (no optimizer impact). Clamp `rate − demandRate` at 0.
- **L-3.** `validateHousePlan` doesn't require `downPayment ≤ purchasePrice` (engine clamps `loanAmountNeeded ≥ 0`; cosmetic inconsistency only).
- **L-4.** `formatMonthYear` display format changed `"MMM yyyy"` → `"MM/yyyy"` inside an F4 diff — deliberate VI localization by the look of the rest, but it's an unflagged display-contract change to chart axes.

---

## Red-team pin compliance matrix (spot-checked in code)

| # | Pin | Status | Evidence |
|---|-----|--------|----------|
| F1 | Realizable-cash fill, take ≤ principal, NaN guard | PASS | `withdrawal-descriptor.ts:37-82` (rule-aware `withdrawnCash`, ≤0 excluded), `withdrawal-optimizer.ts:57-63` (linear solve, cap at principal, ROUND_UP conservation); tests incl. conservation per rule kind |
| F2 | Ledger proceeds inflow + post-withdrawal set + t0 | PASS | `house-purchase-cashflow.ts:102` (proceeds), `house-purchase-engine.ts:27-40` (applyWithdrawalPlan), t0 doc lines 12-18; per-row conservation test |
| F3 | version 3, key `fdp-state-v1`, idempotent normalizer | PASS | `use-loan-store.ts:171,177`, `normalize-persisted-state.ts` (pure, idempotent), v1/no-housePlan fixtures tested |
| F4 | throw + validators + rehydrate coerce + boundary + lenient formatters | PARTIAL | all four layers exist (`date.ts`, `json-state.ts:53`, `normalize-persisted-state.ts`, `app/error.tsx`) — **gap: scenario dates (H-2)** |
| F5 | No temporal-input throws; error-state hooks | PASS | `daysBetween` clamps ≥0; `not-yet-deposited` exclusion; `use-derived-savings.ts` / `use-derived-house-plan.ts` full try/catch, per-record error messages; form blocks maturity ≤ deposit |
| F6 | Custom all-or-nothing; deterministic fixtures | PASS | optimizer lines 40-49; fixture at optimizer test :140-159; no property-test deps |
| F7 | Auto-renew never free; warning | PASS (engine) | `early-withdrawal-engine.ts:92-107`; **ledger residue = M-3** |
| F8 | Cash-first pre-pass | PASS | `house-purchase-engine.ts:162-167`; cash-rich zero-withdrawal test |
| F9 | financial-impact in P3; housePlan single source; explicit requirement binding | PASS | `financial-impact.ts` pure; `downPaymentRequirementId` + unbind-on-delete (`use-loan-store.ts:152-161`) |
| F10 | Caps + domain validators + CSV escaper | PARTIAL | savings/house fully capped (`json-state.ts:119-307`); CSV escaper + hostile tests — **gaps: loan config caps (H-1), numeric over-escaping (M-2)** |
| F11 | taxWarning deleted | PASS | zero references in src/ |
| F12 | C ≠ D | PASS | `highestPenaltyLastComparator` (penalty component, `withdrawal-descriptor.ts:119-121`); C≠D fixture asserts divergent orderings |
| F13 | Inflation display-only + label | PASS | `toRealValue` (money.ts) used only in `investment-comparison-table.tsx`; label "giá trị thực, đã trừ lạm phát"; comparison logic untouched |
| F14 | differenceInCalendarDays; no savings-day-count module; boundary convention | PASS | `term-deposit-engine.ts:26-29`; deposit-exclusive/maturity-inclusive documented + `daysHeld === fullTermDays ⇒ afterMaturity` |
| F15 | investmentPortfolio, bonus wiring (no double-count), LoanConfig mapping, apply undo + staleness | PASS | types + validator; `decideBonusWiring` rejects pre-purchase bonus (tested); mapping pinned by full-schedule equality test; `preApplyLoanAmount`/`appliedLoanAmount` + stale badge in `financial-impact-panel.tsx:66-69,118-127` |

## Security summary
- **XSS:** no `dangerouslySetInnerHTML` / `innerHTML` / `eval` anywhere in src/ — user-entered names render only as React text nodes. Clean.
- **CSV injection:** shared escaper, hostile-name tests pass; over-escaping issue is usability (M-2), not security.
- **localStorage tampering:** normalizer + error-state hooks cover savings/house slices well; residual vectors are H-1 (freeze) and H-2 (boundary loop).
- **Phase-1 math:** fixed-fee once-per-month verified (`loan-engine.ts:98-110` — flat fee charged once on the aggregated month, percent rules per-event with correct decrementing base + test); Actual/365, ROUND_UP fill conservation, Circular-04 Method A all correct.

## Recommended actions (priority order)
1. H-1: cap `config.termYears` (1–50) + `config.amount` (0–1e15) in `validateConfig`, form, and normalizer.
2. H-2: ISO-validate `strategy.repayments[].date` in `validateScenarios` + drop in normalizer.
3. M-1: fix §17 reference-frame mismatch (`be.months` → measure from first extra).
4. M-2: numeric-cell exemption in `escapeCsvCell` + test updates.
5. M-3: don't credit auto-renew maturities as cash in the house ledger.
6. M-4: pass full `savingsRemaining` from `useDerivedSavings`.

## Unresolved questions
- Should `investmentParams` numerics get import bounds while touching H-1? (Not a freeze vector; cheap to add.)
- M-3 fix semantics: on auto-renew rollover, carry principal only or principal+interest into `heldPrincipal`? (Same-rate renewal assumption suggests principal+interest.)

**Score:** 7.5/10 — **Verdict: APPROVE_WITH_FIXES**
