# Project Overview & Product Development Requirements (PDR)

## What is the application?

**Loan Optimization & Financial Decision Planner** is a frontend-only web application that helps users make optimal financial decisions about home loans. It answers critical questions:

- How much total interest will I pay over the lifetime of the loan?
- Should I repay the loan early, and if so, when?
- Is the prepayment penalty worth paying?
- How much interest can I save by early repayment?
- How many months/years can I shorten my loan?
- Should I invest my money instead of repaying the loan?
- Which financial strategy maximizes my net worth?

Rather than a simple calculator, it's a **decision-support system** offering scenario comparison, break-even analysis, investment comparisons, and financial recommendations.

## Stack & Deployment

- **Frontend:** Next.js 14.2 (App Router, React 18.3, TypeScript strict)
- **Styling:** TailwindCSS 3.4 + shadcn/ui
- **State:** Zustand 4.5 (with LocalStorage persistence)
- **Charting:** Recharts 2.13
- **Financial Math:** Decimal.js (for precision), date-fns
- **Testing:** Vitest (engine math only)
- **Deployment:** Static build (no backend, no server)

Data persists across browser sessions in LocalStorage. Single-page app with tabbed layout.

## Core Features

### 1. Loan Configuration (PRD §4)
- Loan amount (principal)
- Start date & term (years)
- Repayment method: **EMI** (Equal Monthly Installment) or **Equal Principal**
- Currency: VND (default, switchable—no FX conversion)

### 2. Interest Configuration (PRD §5)
Two models:
- **Fixed:** Same rate for entire loan
- **Fixed-then-Floating:** Fixed rate for N months, then floating (base rate + margin)

Support for user-maintained base-rate timeline—when a bank changes rates, future payments auto-recalculate.

### 3. Penalty Rules (PRD §7)
Configurable early-repayment penalties by loan year:
- **Percent of extra payment** (e.g., 2% of amount paid early)
- **Percent of remaining principal** (e.g., 1% of what's left)
- **Fixed fee** (e.g., 50M VND)

Penalty % decreases over loan lifetime (common: 2% Y1, 1.5% Y2, 1% Y3, 0% Y4+).

### 4. Early Repayment Management (PRD §9)
- Create unlimited early repayments with date, amount, and optional note (e.g., "Annual Bonus")
- Edit & delete repayments
- Multiple repayments in same month allowed
- Penalties auto-calculated based on config

### 5. Loan Recalculation (PRD §10)
Two modes:
- **Reduce Loan Term:** Monthly payment stays the same, loan finishes earlier
- **Reduce Monthly Payment:** Loan duration stays the same, payment becomes smaller

### 6. Schedule & Timeline (PRD §8, §12)
Month-by-month repayment schedule showing:
- Payment date, beginning/ending principal, interest rate
- Interest, principal, scheduled payment, extra payment, penalty
- Visual markers for rate changes, extra payments, loan completion

Paginated table view with exportable data.

### 7. Financial Metrics (PRD §19)
- **Effective Interest Cost:** Actual borrowing cost after prepayments
- **Net Savings:** Interest saved minus penalty paid
- **NPV (Net Present Value):** Discount future cash flows to today's value
- **IRR (Internal Rate of Return):** Annualized return on early repayment (e.g., "equivalent to 13.8% guaranteed investment")
- **Break-even period:** How many months until interest saved exceeds penalty

### 8. What-if Analysis (PRD §15)
Instant simulation: "What if I repay 20M today?"
- Shows interest saved, penalty, net savings, loan shortened, break-even time
- Multiple amount buttons (50M, 100M, 500M, etc.)

### 9. Break-even Analysis (PRD §16)
Key feature: displays
- Penalty paid (amount)
- Monthly interest saved
- Break-even time (when interest saved > penalty paid)

Helps users visualize whether early repayment ROI justifies the penalty.

### 10. Financial Recommendation (PRD §17)
Auto-generated recommendation: "Early repayment is recommended" or "NOT recommended" with reasoning:
- Penalty amount & rate
- Interest saved
- Net savings
- Break-even period
- Whether break-even falls within remaining penalty window

### 11. Investment Comparison (PRD §18)
Compare two strategies:
- **Option A:** Repay loan early
- **Option B:** Invest the money instead

User enters:
- Expected investment return (% p.a.)
- Tax on gains (%)
- Inflation (%)

Shows side-by-side comparison:
- Interest paid / investment gain
- Loan balance / net worth impact
- Auto-recommends optimal strategy

### 12. Scenario Management (PRD §14)
Create multiple strategies (scenarios) and compare side-by-side:
- **"No repayment"** — loan as-is
- **"Repay 50M every year"** — fixed annual repayment
- **"Annual bonus"** — explicit one-off repayments on specific dates
- **"Threshold-based"** — repay when monthly savings exceed threshold
- **"Lump after 5 years"** — single large repayment after N years

View all scenarios in one comparison table.

### 13. Charts (PRD §13)
Four Recharts visualizations:
- **Remaining Principal:** Original vs Optimized loan overlay
- **Interest Paid:** Yearly breakdown
- **Cash Flow (Monthly):** Stacked bars (scheduled payment, extra payment, penalty)
- **Interest vs Principal:** Stacked bars showing repayment composition over time

### 14. Import/Export (PRD §20)
- **Import JSON:** Load saved loan configuration + scenarios + early repayments
- **Export JSON:** Save entire state for sharing or backup
- **Export CSV:** Schedule table + charts data for Excel

## Architecture Principle

**PRD §21 — All calculations are isolated from the UI.**

- Pure financial library in `src/lib/loan-engine/` — no React/Next.js imports
- Reusable across web, mobile, backends, or scripting
- UI never performs math; only reads engine output
- Enables easy extension (PRD §22) for multiple loans, refinancing, adjustable repayment frequency, cloud sync, mobile, PWA, AI recommendations

## Extension Points (PRD §22)

Designed for:
- **Multiple loans** — manage portfolio of loans
- **Different banks** — bank-specific rules & penalties
- **Refinancing comparison** — calculate switch costs vs benefits
- **Adjustable repayment frequency** — weekly/bi-weekly instead of monthly
- **Variable penalty rules by bank**
- **Cloud synchronization** — sync across devices
- **Mobile** — reuse engine library
- **PWA** — offline support
- **AI recommendation engine** — smarter insights based on user patterns

## Acceptance Criteria

✓ All PRD §4–§20 features implemented
✓ Engine is pure & framework-free
✓ Data persists across reload (LocalStorage)
✓ JSON/CSV import-export functional
✓ Engine math unit-tested (45+ tests passing)
✓ `npm run build` passes; tsc strict mode clean
✓ Responsive UI on desktop/tablet
✓ Single-page app with tabbed layout

## Currency & Localization

**Default:** Vietnamese Dong (VND)
**Switchable:** Users can select currency for display (no FX conversion applied—just display label)
**Wire Format:** All money is stored as decimal strings (e.g., "1500000") for LocalStorage safety; dates are ISO strings.

## No Backend

- All computation happens client-side
- No API, no authentication, no database
- Data lives in browser LocalStorage only
- Sharable via JSON export/import

## Success Metric

Users can confidently answer: "Should I pay off my loan early?" with clear numbers on interest saved, penalty cost, net benefit, and break-even timeline.
