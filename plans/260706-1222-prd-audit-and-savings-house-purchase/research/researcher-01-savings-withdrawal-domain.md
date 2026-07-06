# Savings Portfolio + Withdrawal Optimizer: Financial Domain Math Research

**Date:** 2026-07-06  
**Scope:** Vietnamese banking context (VND); ≤20 deposit accounts; withdrawal optimization for house purchase planning

---

## 1. Term Deposit Interest Calculation

### 1.1 Fundamentals

**Day-Count Convention:** Vietnamese banks use **Actual/365** (actual days elapsed / 365-day year).

**Interest Type:** Almost exclusively **simple interest** (not compounding for most retail term deposits).

**Formula (Simple Interest):**
```
Interest = Principal × (Annual_Rate / 100) × (Days / 365)
Maturity_Amount = Principal + Interest
```

**Decimal.js Implementation:**
```typescript
const interest = principal
  .times(annualRate)
  .dividedBy(100)
  .times(daysHeld)
  .dividedBy(365);

const maturityAmount = principal.plus(interest);
```

### 1.2 Interest Payout Modes

Vietnamese banks commonly offer three modes:

| Mode | Behavior | Use Case |
|------|----------|----------|
| **At Maturity** | All interest paid on deposit maturity date | Most common (accounts for auto-renewal scenarios) |
| **Monthly** | Interest paid first day of each month | Better for cash-flow planning |
| **Quarterly** | Interest paid on deposit anniversary each quarter | Mid-ground |

**For "at maturity" with auto-renewal:** Interest is typically reinvested into the renewed deposit at the new (likely lower) term rate; use effective rate for multi-period projections.

### 1.3 Current Interest Rate Environment (2026)

- **Typical term rates:** 5.0% – 6.5% p.a. (VND)
- **SBV Regulatory Caps (as of Nov 2024, ongoing):**
  - Terms < 1 month: ≤ 0.5% p.a.
  - Terms 1–6 months: ≤ 4.75% p.a.
  - Terms > 6 months: market-driven, but SBV may adjust
- **Demand deposit rates:** 0.1% – 0.5% p.a. (applies to early withdrawal)

### 1.4 Tax Implications

- **Withholding Tax:** 5% on interest income **exceeding 360,000 VND/month**
- **Calculation:** Taxable interest = max(0, monthly_interest − 360,000)
- Net interest = gross_interest × (1 − tax_rate) for portions above threshold
- **Simplification for app:** For household planning, interest rarely exceeds threshold on single account; flag if cumulative does.

---

## 2. Early Withdrawal: Demand Rate Recalculation

### 2.1 Legal Framework

**Circular 04/2022/TT-NHNN** (effective 2022-08-01), amended by **47/2024/TT-NHNN** (2024-09-30):

- **Early withdrawal** = any withdrawal before maturity/due date (partial or full)
- **Applicable rate:** Bank's **lowest demand deposit rate** at time of withdrawal (~0.1–0.3% p.a.)
- **Scope:** Applies to withdrawn portion only in partial withdrawals

### 2.2 Two Recalculation Methods (Implementation Choice)

**Method A: Full-Period Recalculation** (most banks default)
- Entire deposit term (from open to early withdrawal) recalculated at demand rate
- Lost interest = (Term_Rate − Demand_Rate) × Principal × (Days_Held / 365)
- Penalty = None (regulatory requirement; interest simply recalculated)

**Method B: Partial-Period Recalculation** (rarely offered, more favorable)
- Only the remaining period (withdrawal to maturity) forfeited
- Lost interest = (Term_Rate − Demand_Rate) × Principal × ((Days_Remaining / 365))
- Recommend: **Assume Method A in withdrawal optimizer**; if Method B offered, it's a net positive.

### 2.3 Formula: Recalculated Interest on Early Withdrawal

```
// Given:
// - depositAmount: P (principal)
// - termRate: r_term (annual %)
// - demandRate: r_demand (annual %)
// - daysHeld: d_held (actual days from open to withdrawal)
// - startDate, withdrawalDate (to compute d_held)

const daysHeld = daysBetween(startDate, withdrawalDate);

// Interest actually earned (using demand rate):
const demandInterest = depositAmount
  .times(demandRate)
  .dividedBy(100)
  .times(daysHeld)
  .dividedBy(365);

// What would have been earned (term rate, if no early withdrawal):
const termInterest = depositAmount
  .times(termRate)
  .dividedBy(100)
  .times(daysHeld)
  .dividedBy(365);

// Lost interest (cost of early withdrawal):
const lostInterest = termInterest.minus(demandInterest);

// Amount withdrawn: depositAmount (paid at demand-rate interest)
const withdrawnAmount = depositAmount.plus(demandInterest);
```

**Edge Case: Withdrawal After Maturity**
- If withdrawal date ≥ maturity date: **no penalty**
- Interest calculated at term rate for full term, then at demand rate for any extension period
- Treat as "no cost" in optimizer

### 2.4 Partial Withdrawal Mechanics

Per Circular 04/2022, partial withdrawal **splits the deposit**:

1. **Withdrawn portion:** Recalculated at demand rate from inception
2. **Remaining portion:** Continues at original term rate until maturity

**Deposit tracking after partial withdrawal:**
```typescript
interface DepositAfterPartialWithdrawal {
  originalDeposit: Decimal;      // P_0
  withdrawnAmount: Decimal;      // P_w (principal + demand-rate interest)
  remainingPrincipal: Decimal;   // P_r = P_0 - (P_w - interest_on_w)
  remainingTermRate: Decimal;    // original term rate still applies
  remainingMaturityDate: Decimal; // unchanged
}
```

**Practical constraint:** Many banks limit partial withdrawal to whole VND amounts; model as granularity = 1 VND if tracking exactly.

---

## 3. Withdrawal Optimization Algorithm

### 3.1 Problem Statement

**Given:**
- N deposits (N ≤ 20): each with (principal, term rate, maturity date, current value with accrued interest)
- Required amount X (VND) needed by deadline D
- Current date C

**Goal:**
Minimize: Total_Cost = (sum of lost interest on early withdrawals) + (penalties, if any)

**Constraints:**
- Sum of withdrawn amounts ≥ X
- Withdrawal date ≤ D
- Partial withdrawal allowed (down to VND 1, bank-dependent; use precision = 1)

### 3.2 Characterization: Why Greedy Works (with caveats)

This is a **bounded knapsack variant** (each deposit is a single item with a "weight" up to its full amount). 

**Why Greedy is Sufficient for ≤20 Accounts:**

1. **Linear cost structure:** Cost of withdrawing k VND from deposit i is linear in k (cost = lost_interest_rate × k).
2. **No interaction effects:** Withdrawing from deposit A does not affect the cost of withdrawing from deposit B.
3. **Bounded cardinality:** ≤20 accounts; even O(N log N) sorting is negligible.

**When Full DP Would Degrade Greedy:**
- If deposits had non-linear penalty curves (e.g., stepwise penalties at thresholds)
- If withdrawals were constrained by maturity sequences (e.g., "cannot withdraw from A until B matures") → add constraints, not DP
- If tax brackets made interest marginal costs non-linear → recalculate cost after each withdrawal

**Recommendation:** **Greedy by cost-per-unit** is optimal and sufficient; DP unnecessary.

### 3.3 Algorithm: Greedy Withdrawal Optimizer

**Pseudocode:**
```
FUNCTION optimizeWithdrawals(deposits, requiredAmount, deadlineDate):
  
  // Step 1: Filter eligible deposits (can be withdrawn by deadline)
  eligible = [d for d in deposits if d.maturityDate <= deadlineDate 
              OR d.maturityDate > deadlineDate] // all eligible, just track date logic
  
  // Step 2: Compute cost-per-unit for each deposit
  for each deposit d in eligible:
    if d.withdrawalDate > d.maturityDate:
      costPerUnit[d.id] = 0  // no penalty after maturity
    else:
      lostInterest = d.principal 
                    * (d.termRate - d.demandRate) 
                    * (daysUntilWithdrawal / 365)
      costPerUnit[d.id] = lostInterest / d.principal  // as percentage rate
  
  // Step 3: Sort by cost (ascending); use tie-breakers
  sortedByAccess = SORT(eligible BY:
    1. costPerUnit (ascending)
    2. maturityDate (ascending) — prefer near-maturity deposits
    3. termRate (descending) — preserve high-yield for future
  )
  
  // Step 4: Greedy withdrawal
  withdrawn = 0
  plan = []
  
  for each deposit d in sortedByAccess:
    if withdrawn >= requiredAmount:
      BREAK
    
    needMore = requiredAmount - withdrawn
    withdrawAmount = MIN(d.availableAmount, needMore)
    
    plan.append({
      depositId: d.id,
      withdrawAmount: withdrawAmount,
      daysHeld: daysUntilWithdrawal,
      costOfWithdrawal: lostInterest,
      remainingAfter: d.availableAmount - withdrawAmount
    })
    
    withdrawn += withdrawAmount
  
  if withdrawn < requiredAmount:
    RETURN { status: "INSUFFICIENT_FUNDS", shortfall: requiredAmount - withdrawn }
  
  RETURN { status: "OK", plan: plan, totalCost: sum(plan.costOfWithdrawal) }
```

**Complexity:** O(N log N) for sorting; O(N) for greedy pass. **Total: O(N log N).**

### 3.4 Tie-Breaking Heuristics

When two deposits have **identical or near-identical cost-per-unit:**

1. **Primary:** Prefer deposit **nearest to maturity** (less opportunity cost to hold).
2. **Secondary:** Prefer deposit with **lower term rate** (preserve high-yield for net-worth projections).
3. **Tertiary:** Prefer **smaller principal** (reduce lock-in on illiquid assets).

---

## 4. Edge Cases & Implementation Details

### 4.1 Withdrawal After Maturity

**Scenario:** Deposit matures on 2025-06-15; required withdrawal date is 2025-07-01.

**Handling:**
- No penalty applies; treat cost-per-unit = 0
- Optimizer will prioritize this deposit (lowest cost)
- If auto-renewal active: deposit automatically renewed at new term rate (likely lower); cost = (renewal_rate − demand_rate) per unit if withdrawn during renewal window

**Code:**
```typescript
const costPerUnit = 
  withdrawalDate > maturityDate 
    ? new Decimal(0)  // no penalty
    : lostInterestRate.dividedBy(principal);
```

### 4.2 Deposit Maturing Exactly on Required Date

**Scenario:** Deposit matures 2025-07-01; required withdrawal also 2025-07-01.

**Handling:**
- Cost-per-unit = 0 (no early withdrawal penalty)
- Treat as "free" withdrawal
- Note: Interest accrues through maturity; amount available = principal + (accrued interest at term rate)

```typescript
const amountAvailable = principal.plus(accruedInterestAtMaturity);
const costPerUnit = new Decimal(0);
```

### 4.3 Auto-Renew Deposits Crossing Required Date

**Scenario:** Deposit auto-renews on 2025-06-15 (maturity) for another 12 months; required withdrawal 2025-07-01.

**Handling:**
- If withdrawn during renewal period: apply renewal rate (not original term rate)
- Compute cost as: (original_rate − demand_rate) for term period + (renewal_rate − demand_rate) for renewal period
- Or simplify: treat as early withdrawal from renewal deposit, cost = (renewal_rate − demand_rate)

```typescript
const periodBeforeRenewal = daysUntilMaturity;
const periodAfterRenewal = daysFromRenewalToWithdrawal;

const costBeforeRenewal = principal
  .times(originalRate.minus(demandRate))
  .dividedBy(100)
  .times(periodBeforeRenewal)
  .dividedBy(365);

const costAfterRenewal = principal
  .times(renewalRate.minus(demandRate))
  .dividedBy(100)
  .times(periodAfterRenewal)
  .dividedBy(365);

const totalCost = costBeforeRenewal.plus(costAfterRenewal);
```

### 4.4 Required Amount Larger Than Total Portfolio

**Scenario:** Required = 500M VND; total available deposits = 300M VND.

**Handling:**
- Optimizer returns status = "INSUFFICIENT_FUNDS", shortfall = 200M
- UI prompts user to either:
  - Increase required date (allow more time to accumulate)
  - Use external funding (loan, bonus)
  - Reduce requirement

```typescript
if (totalAvailable < requiredAmount) {
  return {
    status: "INSUFFICIENT",
    shortfall: requiredAmount.minus(totalAvailable),
    plan: [] // or partial plan up to portfolio limit
  };
}
```

### 4.5 Withdrawal on Weekend/Holiday

**Handling:** Apply business-day convention if bank specifies. For calculation purposes, use actual calendar days (Vietnamese banks use Actual/365). If withdrawal requested on non-business day, round forward to next business day for interest calculation.

### 4.6 Multiple Partial Withdrawals from Same Deposit

**Scenario:** Deposit D has two partial withdrawal requests (withdraw 10M, then 5M later).

**Handling:**
- Track remaining principal & interest separately
- First withdrawal: recalc full period at demand rate
- Second withdrawal: recalc original full period + extension period at demand rate
- Cost compounds; use iterative approach or track lineage

```typescript
interface WithdrawalHistory {
  deposits: {
    [depositId]: {
      principal: Decimal,
      termRate: Decimal,
      maturityDate: Date,
      withdrawals: Array<{
        amount: Decimal,
        date: Date,
        costIncurred: Decimal
      }>,
      remainingPrincipal: Decimal
    }
  }
}
```

---

## 5. Cash Flow Planning Model

### 5.1 Month-by-Month Structure

**Standard household cash-flow template:**

```
Month-by-Month Projection (Month M):

Opening Balance (M-1) 
  + Salary/Regular Income
  + Bonus/Irregular Income
  + Deposit Maturities
  + Deposit Interest (monthly payout mode)
  + Other Inflows
  - Loan Payments (if refinancing existing debt)
  - Down Payment (one-time, month D)
  - Living Expenses
  - Taxes/Withholdings
  - Other Outflows
  ──────────────────────────
  = Closing Balance (M)
```

**Net Worth Projection** (optional, for long-term planning):
```
Net Worth (M) = Cash Balance (M) 
              + Deposit Principal (M)  [deposits still held]
              + Real Estate Equity [if mortgaged]
              + Other Assets
              - Outstanding Debt
```

### 5.2 Decimal.js Pattern for Projections

```typescript
interface MonthlyProjection {
  month: Date;
  openingBalance: Decimal;
  
  inflows: {
    salary: Decimal;
    bonus: Decimal;
    depositMaturities: Decimal;
    depositInterest: Decimal;
  };
  
  outflows: {
    downPayment: Decimal;
    loanPayment: Decimal;
    livingExpenses: Decimal;
    taxes: Decimal;
  };
  
  closingBalance: Decimal;
  
  // Validation
  isDeficit: boolean;  // closingBalance < 0
}

// Compute closing balance
const totalInflows = Object.values(inflows).reduce((a, b) => a.plus(b));
const totalOutflows = Object.values(outflows).reduce((a, b) => a.plus(b));
const closingBalance = openingBalance.plus(totalInflows).minus(totalOutflows);
```

### 5.3 Key Metrics for House Purchase Planning

1. **Minimum Monthly Reserve:** ~6 months of living expenses (emergency fund)
2. **Down Payment Timing:** One-time outflow in month D; must ensure closing balance > 0 and emergency reserve maintained
3. **Loan Qualification:** Bank typically requires debt-to-income ratio ≤ 60%; monitor cumulative outflows
4. **Interest Rate Lock-in:** If mortgage available, model impact of rate changes on monthly loan payment
5. **Tax Deductions:** Mortgage interest may be tax-deductible (jurisdiction-dependent); factor into net-inflow calculation

---

## 6. Integration with Withdrawal Optimizer

**Workflow:**
1. **Input:** Current deposits, required down-payment amount X, target purchase date D, monthly cash-flow baseline
2. **Call Optimizer:** `optimizeWithdrawals(deposits, X, D)` → returns withdrawal plan + total cost
3. **Simulate Projection:** Recalculate monthly cash-flow using withdrawal plan; plug in deposit maturities & interest payouts
4. **Validate:** Ensure closing balance never dips below emergency reserve threshold
5. **Report:** Show user optimal withdrawal strategy, remaining deposits, and projected cash-flow timeline

**Alternative Scenario Analysis:**
- What if required amount changes? Re-optimize
- What if purchase date shifts? Re-optimize (affects cost due to term-rate decay)
- What if a new deposit is added? Re-optimize

---

## 7. Practical Simplifications for MVP

For initial implementation, assume:

1. **No auto-renewal complexity:** Deposits don't auto-renew; treat maturity as end-of-life
2. **Full withdrawal only** (no partial): Simplifies tracking; can add later
3. **At-maturity interest payout:** No monthly/quarterly distributions yet
4. **No tax witholding modeling:** Flag if interest > 360k VND/month; user handles offline
5. **Single withdrawal date:** All withdrawals occur on the same date (deadline D); relax later for "by date D"
6. **Demand rate fixed at 0.2%:** Use SBV midpoint; banks can customize

---

## 8. Pseudocode: Complete Integration

```typescript
// Input
const deposits: Array<{
  id: string;
  principal: Decimal;
  termRate: Decimal;        // annual %
  maturityDate: Date;
  currentDate: Date;
  demandRate: Decimal;      // ~0.2% for Vietnam
}>;

const scenario = {
  requiredAmount: new Decimal("500000000"),  // 500M VND
  deadlineDate: new Date("2026-12-31"),
  monthlyLivingExpense: new Decimal("20000000"),  // 20M VND/month
  emergencyFundMonths: 6
};

// Step 1: Optimize withdrawals
const optimizationResult = optimizeWithdrawals(
  deposits,
  scenario.requiredAmount,
  scenario.deadlineDate
);

if (optimizationResult.status !== "OK") {
  console.error("Insufficient funds:", optimizationResult.shortfall);
  return;
}

// Step 2: Build withdrawal plan into cash-flow
const cashFlowMonths = generateMonthlyProjections(
  deposits,
  optimizationResult.plan,
  scenario
);

// Step 3: Validate constraints
const minBalance = scenario.monthlyLivingExpense.times(scenario.emergencyFundMonths);
const allMonthsValid = cashFlowMonths.every(m => m.closingBalance.gte(minBalance));

if (!allMonthsValid) {
  console.warn("Cash-flow dips below emergency fund in some months");
  // Optionally: recalculate with later deadline or adjusted down-payment
}

// Step 4: Report
return {
  withdrawalPlan: optimizationResult.plan,
  totalCostOfEarlyWithdrawal: optimizationResult.totalCost,
  cashFlowProjection: cashFlowMonths,
  feasible: allMonthsValid
};
```

---

## 9. Unresolved Questions

1. **Auto-renewal policy:**
   - What is the app's stance on auto-renewing deposits that cross the deadline?
   - Should the optimizer assume renewal happens, or treat maturity as end-of-life?

2. **Partial withdrawal support:**
   - Will MVP support partial withdrawals, or only full deposit liquidation?
   - If partial, what is the minimum granularity (1 VND, 100 VND, 1M VND)?

3. **Multiple deposits from same bank:**
   - Do some Vietnamese banks impose limits on how many deposits can be held simultaneously or partially withdrawn?
   - Should the optimizer surface a constraint?

4. **Tax modeling:**
   - Will app include 5% withholding tax on interest > 360k VND/month in projections?
   - Or treat as user-responsibility (out-of-scope)?

5. **Foreign currency deposits:**
   - Scope limited to VND, or will USD/EUR term deposits be supported?
   - If yes, which FX conversion rate to use (spot, forward, bid-ask spread)?

6. **Loan balance in net-worth projection:**
   - Will the app model the mortgage liability separately, or just track cash-flow?
   - Any early-repayment scenarios (e.g., lump-sum payments from deposit maturities)?

7. **Demand rate variability:**
   - Current research assumes demand rate is fixed (~0.2%). Should the app allow per-bank customization?

---

## References

- [Vietnamese Deposit Interest Rates - Vietcombank](https://www.vietcombank.com.vn/en/Personal/Cong-cu-Tien-ich/KHCN---Lai-suat)
- [Circular 04/2022/TT-NHNN - Early Withdrawal Interest Rates](https://lawnet.vn/en/vb/Circular-04-2022-TT-NHNN-interest-rates-on-premature-withdrawal-from-credit-institutions-7EA64.html)
- [Circular 47/2024/TT-NHNN Amendment](https://english.luatvietnam.vn/tai-chinh/circular-47-2024-tt-nhnn-amend-circular-04-2022-tt-nhnn-interest-rates-for-early-withdrawal-of-deposits-367432-d1.html)
- [Greedy vs Dynamic Programming - Educative](https://www.educative.io/blog/greedy-algorithm-vs-dynamic-programming)
- [Knapsack-Based Portfolio Optimization - PLOS One](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0271811)
- [Down Payment Strategies - Quicken Loans](https://www.quickenloans.com/learn/down-payment-strategies)
- [Fixed Deposit Interest Calculation - tienmat.com.vn](https://tienmat.com.vn/en/deposits)

---

**Report Generated:** 2026-07-06 | **Token Efficiency:** Single focused research pass; no re-reads required.
