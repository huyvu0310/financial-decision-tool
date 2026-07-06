Loan Optimization & Financial Decision Planner

1. Project Overview

Objective

Build a web application that helps users make the optimal financial decision regarding their home loan.

Instead of only calculating monthly repayments, the application should answer questions like:

* How much interest will I pay over the lifetime of the loan?
* If I have extra money today, should I repay the loan early?
* Is paying the prepayment penalty worth it?
* How much interest can I save?
* How many months/years can I shorten my loan?
* Should I invest my money instead of repaying the loan?
* Which strategy maximizes my net worth?

The application should support accurate loan simulations and compare multiple financial strategies.

⸻

2. Core Principles

The application must satisfy the following principles:

* Accurate financial calculations
* Flexible loan configuration
* Real-time simulation
* Scenario comparison
* Decision support instead of simple calculation
* Easily extendable for future banking rules

⸻

3. Technical Stack

* Next.js (App Router)
* React
* TypeScript
* TailwindCSS
* shadcn/ui
* Zustand
* Recharts
* Decimal.js (avoid floating-point precision issues)
* date-fns

No backend.

Persist data in LocalStorage.

⸻

4. Loan Configuration

Required Inputs

Field	Description
Loan Amount	Initial principal
Loan Start Date	Loan start date
Loan Term	Years
Repayment Method	EMI (default), Equal Principal
Interest Type	Fixed / Floating
Currency	Optional

⸻

5. Interest Configuration

Support two interest models.

Fixed Interest

Example

* 6.8% for entire loan

⸻

Fixed then Floating

Example

Period	Interest
First 24 months	6.8%
After Month 24	Floating

Floating rate formula:

Base Rate + Margin

Example

Savings Rate
+
3.5%

Users can manually update the base rate whenever the bank changes it.

Example:

Effective Date	Base Rate
Jan 2026	5%
Jul 2026	5.3%
Jan 2027	5.6%

The application automatically recalculates all future repayments.

⸻

6. Repayment Method

Support:

EMI

Equal monthly payment.

Monthly payment remains constant.

Interest decreases.

Principal increases.

⸻

Equal Principal

Equal principal every month.

Interest decreases.

Monthly payment decreases over time.

⸻

7. Prepayment Penalty Rules

Support configurable penalty rules.

Example

Year	Penalty
Year 1	2%
Year 2	1.5%
Year 3	1%
Year 4+	0%

Additionally support:

Penalty Type

* Percentage of extra payment
* Percentage of remaining principal
* Fixed fee

The engine should support all three.

⸻

8. Loan Schedule

Generate complete repayment schedule.

Each row contains

* Month
* Payment Date
* Beginning Principal
* Interest Rate
* Interest
* Principal
* Scheduled Payment
* Extra Payment
* Penalty
* Ending Principal

⸻

9. Early Repayment

Users may create unlimited early repayments.

Each repayment contains

* Date
* Amount
* Note (optional)

Example

Annual Bonus
Salary Increase
Investment Profit

Support:

* Add
* Edit
* Delete

Multiple repayments within the same month are allowed.

⸻

10. Loan Recalculation

Support two recalculation modes.

Reduce Loan Term

Monthly payment stays the same.

Loan finishes earlier.

⸻

Reduce Monthly Payment

Loan duration stays the same.

Monthly payment becomes smaller.

⸻

11. Dashboard

Display

Original Loan

* Total Interest
* Total Payment
* Total Principal
* Loan End Date

⸻

Optimized Loan

* Total Interest
* Total Payment
* Total Penalty
* Loan End Date

⸻

Savings

Display

* Interest Saved
* Penalty Paid
* Net Savings
* Months Reduced
* Years Reduced

⸻

12. Interactive Timeline

Detailed repayment table.

Highlight

* Interest rate changes
* Extra repayments
* Loan completed

⸻

13. Charts

Remaining Principal

Original vs Optimized

⸻

Interest Paid

Yearly chart.

⸻

Cash Flow

Monthly chart.

Include

* Scheduled payment
* Extra payment
* Penalty

⸻

Interest vs Principal

Stacked chart showing repayment composition.

⸻

14. Scenario Management

Users can create multiple strategies.

Examples

Scenario A

No repayment

Scenario B

Repay 50M every year

Scenario C

Repay annual bonus

Scenario D

Repay whenever savings exceed 300M

Scenario E

Repay all investments after 5 years

Users can compare all scenarios side by side.

⸻

15. What-if Analysis

Instant simulation.

Examples

What happens if I repay 20M today?
50M
100M
500M

Display

* Interest Saved
* Penalty
* Net Savings
* Loan shortened
* Break-even time

⸻

16. Break-even Analysis

One of the most important features.

Display

Penalty Paid
10M
Monthly Interest Saved
800,000
Break-even
12.5 months

Meaning:

After 12.5 months, the interest saved becomes greater than the penalty paid.

⸻

17. Financial Recommendation

The application should automatically generate recommendations.

Example

Early repayment is recommended.
Reason
Penalty:
2%
Interest Saved:
145M
Net Savings:
142M
Break-even:
9 months

Another example

Early repayment is NOT recommended.
Penalty is too high.
Break-even exceeds remaining penalty period.

⸻

18. Investment Comparison

Users enter

* Expected investment return
* Tax
* Inflation

Compare

Option A

Repay loan.

Option B

Invest money.

Display

Metric	Repay	Invest
Interest Paid		
Investment Gain		
Loan Balance		
Net Worth		

Automatically recommend the better strategy.

⸻

19. Advanced Financial Metrics

Calculate

Effective Interest Cost

Actual borrowing cost after considering prepayments.

⸻

Net Savings

Interest Saved

Penalty Paid

⸻

Return on Early Repayment

Interest Saved
/
Extra Payment

⸻

Net Present Value (NPV)

Discount all future cash flows to today’s value.

Allows comparison between investment and repayment.

⸻

Internal Rate of Return (IRR)

Treat early repayment as an investment.

Calculate annualized return.

Example

IRR
13.8%

Meaning

Repaying the loan is financially equivalent to earning a guaranteed 13.8% annual investment return.

⸻

20. Import / Export

Support

* JSON
* CSV

Export

* Loan schedule
* Charts data
* Scenarios

⸻

21. Architecture

All calculations must be isolated from the UI.

src/lib/loan-engine/

Suggested modules

loanEngine.ts
interestEngine.ts
penaltyEngine.ts
scenarioEngine.ts
investmentEngine.ts
metricsEngine.ts
chartEngine.ts

All functions must be pure functions.

No UI dependency.

⸻

22. Future Extensions

Design the engine to support:

* Multiple loans
* Different banks
* Mortgage refinancing comparison
* Adjustable repayment frequency
* Weekly repayment
* Bi-weekly repayment
* Variable penalty rules by bank
* Cloud synchronization
* Mobile support
* PWA
* AI recommendation engine

The calculation engine should be designed as a reusable financial library independent from the web UI.
⸻

# 23. Savings Portfolio Management

## Objective

Allow users to manage all existing savings accounts and use them as part of financial planning.

This feature helps determine which savings account(s) should be withdrawn to minimize financial loss when cash is needed (e.g., buying a house).

## Savings Account

Each savings account contains:

| Field | Description |
|--------|-------------|
| Name | Optional nickname |
| Bank | Optional |
| Principal | Deposit amount |
| Interest Rate | Annual interest rate |
| Deposit Date | Start date |
| Maturity Date | End date |
| Interest Payment | At maturity / Monthly / Quarterly |
| Auto Renew | Yes / No |
| Early Withdrawal Rule | Configurable |

## Early Withdrawal Rule

Different banks have different policies.

Support:

- Lose all interest
- Receive demand interest only
- Fixed penalty
- Custom rule

Example:

| Rule | Description |
|------|-------------|
| Lose All Interest | Interest becomes zero |
| Demand Interest | Recalculate using demand rate |
| Fixed Penalty | Example: 1% of principal |
| Custom | User-defined calculation |

⸻

# 24. Cash Requirement Planner

Users can create cash requirements.

Examples:

| Purpose | Amount | Required Date |
|----------|---------|---------------|
| House Down Payment | 1.5B | 15/08/2026 |
| Car Purchase | 500M | 20/12/2026 |
| Wedding | 300M | 01/03/2027 |

The planner determines how to satisfy each cash requirement.

⸻

# 25. Savings Withdrawal Optimizer

This is the core optimization feature.

Given:

- Multiple savings accounts
- Required cash amount
- Required date

The application automatically recommends which accounts should be withdrawn.

Optimization objectives:

Priority 1: Minimize lost interest.
Priority 2: Minimize early withdrawal penalties.
Priority 3: Preserve higher-yield deposits whenever possible.
Priority 4: Prefer deposits that are close to maturity.

Example

Need: 1.2B before 15 Aug 2026

Available

| Account | Amount | Maturity |
|----------|---------|----------|
| A | 500M | 20 Jul |
| B | 400M | 10 Aug |
| C | 700M | Jan next year |

Recommendation

Withdraw:
- A
- B
- 300M from C

Reason:
- A and B mature before payment date.
- Only part of C needs early withdrawal.
- Estimated lost interest: 5.2M.

⸻

# 26. Compare Withdrawal Strategies

Generate multiple strategies.

Strategy A: Withdraw earliest maturity first.
Strategy B: Withdraw lowest interest first.
Strategy C: Withdraw highest penalty last.
Strategy D: Optimal strategy.

Compare:

| Strategy | Lost Interest | Penalty | Total Cost |
|-----------|--------------|----------|------------|

Highlight the recommended strategy.

⸻

# 27. Financial Impact

After selecting a withdrawal strategy, automatically update:

- Available cash
- Loan amount needed
- Monthly repayment
- Total interest
- Net worth

This allows users to see how savings decisions affect future loans.

⸻

# 28. House Purchase Planner

Allow users to model an entire house purchase.

Inputs:

- Purchase Price
- Down Payment
- Mortgage
- Current Savings
- Expected Bonus
- Expected Salary Increase
- Investment Portfolio
- Savings Accounts

Outputs:

- Cash Flow Timeline
- Loan Timeline
- Savings Timeline
- Net Worth Projection
- Recommended Actions

Example

August: Withdraw Savings A
September: Withdraw Savings B
October: Use annual bonus for early repayment
January: Renew remaining deposits

The planner provides a month-by-month recommendation.
