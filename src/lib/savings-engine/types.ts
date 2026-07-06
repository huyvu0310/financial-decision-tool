import type { RepaymentMethod, Schedule } from "@/lib/loan-engine";

/**
 * Domain types for the savings engine (PRD §23–27).
 *
 * Wire/storage convention matches loan-engine: money is a decimal STRING,
 * dates are ISO strings ("yyyy-MM-dd"), rates are plain `number` percentages
 * per annum (e.g. 6 means 6% p.a.). No tax fields anywhere (F11 — deleted,
 * PRD §23–28 never mentions tax).
 *
 * This file imports `RepaymentMethod`/`Schedule` (types only) from loan-engine
 * — allowed by the one-way dependency (savings-engine → loan-engine, index.ts
 * doc comment); it never imports react/next.
 */

/** When interest is actually paid out. Affects only cash-flow TIMING, never
 * the total interest amount (total is always the same Actual/365 simple-interest
 * formula — see term-deposit-engine.ts). */
export type InterestPayout = "at-maturity" | "monthly" | "quarterly";

export type EarlyWithdrawalRuleKind =
  | "lose-all-interest"
  | "demand-interest"
  | "fixed-penalty"
  | "custom";

export interface EarlyWithdrawalRule {
  kind: EarlyWithdrawalRuleKind;
  /** % p.a., used by "demand-interest" (and the auto-renew past-maturity cost
   * calc for ALL rule kinds). Default 0.2 when omitted. */
  demandRate?: number;
  /** % of withdrawn principal, used by "fixed-penalty". */
  fixedPenaltyPercent?: number;
  /** Decimal string, absolute lost-interest amount, used by "custom".
   * Non-linear w.r.t. withdrawn amount — the optimizer (P3) treats accounts
   * using this rule as all-or-nothing. */
  customLostInterest?: string;
}

export interface SavingsAccount {
  id: string;
  name?: string;
  bank?: string;
  /** Decimal string. */
  principal: string;
  /** % p.a., the account's contracted term rate. */
  interestRate: number;
  /** ISO date; deposit-day is EXCLUSIVE when counting days held. */
  depositDate: string;
  /** ISO date; maturity-day is INCLUSIVE (daysHeld === fullTermDays ⇒ matured). */
  maturityDate: string;
  interestPayout: InterestPayout;
  autoRenew: boolean;
  earlyWithdrawalRule: EarlyWithdrawalRule;
}

/** A future cash need the savings portfolio must fund (PRD §24). */
export interface CashRequirement {
  id: string;
  name?: string;
  /** Decimal string, amount required. */
  amount: string;
  /** ISO date the cash must be available by. */
  requiredByDate: string;
}

export interface EarlyWithdrawalResult {
  /** Realizable cash the account holder actually receives, clamped ≥ 0. */
  withdrawnCash: string;
  /** Interest forfeited vs. holding to maturity at the term rate. */
  lostInterest: string;
  /** Explicit penalty component (fixed-penalty rule only; 0 otherwise). */
  penalty: string;
  /** lostInterest + penalty — the total economic cost of this withdrawal. */
  totalCost: string;
  /** Remaining sub-account after a partial withdrawal; null for full withdrawal. */
  remaining: SavingsAccount | null;
  /** True when the withdrawal date is on/after the account's maturity date. */
  afterMaturity: boolean;
  /** Set only when an auto-renew account is withdrawn past maturity — the
   * renewal cost is a simplified same-rate estimate, never free (F7). */
  renewalWarning?: string;
}

// ----- Withdrawal optimizer / strategy comparison (PRD §25–26, P3) -----

/** A single per-account line inside a {@link WithdrawalPlan}. */
export interface WithdrawalLine {
  accountId: string;
  /** Net realizable cash contributed by this line (rule-aware, F1). */
  withdrawAmount: string;
  /** Principal consumed from the account (≤ account principal). */
  principalUsed: string;
  lostInterest: string;
  penalty: string;
  afterMaturity: boolean;
  renewalWarning?: string;
  /** Remaining principal left in the account after this withdrawal. */
  remainingAfter: string;
}

export type WithdrawalStatus = "OK" | "INSUFFICIENT_FUNDS";

export interface WithdrawalPlan {
  status: WithdrawalStatus;
  lines: WithdrawalLine[];
  excluded: { accountId: string; reason: "not-yet-deposited" | "no-cash" }[];
  totalWithdrawn: string;
  totalLostInterest: string;
  totalPenalty: string;
  totalCost: string;
  /** "0" when status is OK. */
  shortfall: string;
}

export type WithdrawalStrategyId =
  | "earliest-maturity"
  | "lowest-rate"
  | "highest-penalty-last"
  | "optimal";

export interface StrategyResult {
  id: WithdrawalStrategyId;
  label: string;
  plan: WithdrawalPlan;
}

export interface StrategyComparison {
  strategies: StrategyResult[];
  recommendedId: WithdrawalStrategyId;
}

// ----- Cash-requirement planner (PRD §24, P3) -----

export interface RequirementPlan {
  requirementId: string;
  plan: WithdrawalPlan;
}

export interface CashRequirementsPlan {
  plans: RequirementPlan[];
  /** IDs of requirements whose plan ended `INSUFFICIENT_FUNDS`. */
  unmetRequirementIds: string[];
}

// ----- House plan (PRD §27–28, P4 introduces the MINIMAL slice) -----

/**
 * Persisted single source of truth for the §27 financial-impact panel
 * (F9 — replaces a transient "currently selected plan"). Introduced at store
 * `version: 2` with ONLY these fields; P5 extends the same slice with the
 * full §28 planner fields (currentCash, bonus, mortgage, horizon, ...) at
 * `version: 3` — see phase-04 doc "housePlan slice reconciliation".
 */
export interface HousePlanCore {
  /** Decimal string. */
  purchasePrice: string;
  /** Decimal string. */
  downPayment: string;
  /** Binds this plan to one {@link CashRequirement} — the explicit down-payment
   * need the optimizer/impact panel plans against (F9: never a transient pick). */
  downPaymentRequirementId?: string;
  /** Snapshot of `LoanConfig.amount` taken right before §27 "Apply" last wrote
   * to it — enables a one-click revert (F15d). */
  preApplyLoanAmount?: string;
  /** The `loanAmountNeeded` value written into `LoanConfig.amount` by the last
   * §27 Apply. Compared against the live plan's `loanAmountNeeded` to render
   * a staleness badge when the source plan has since changed (F15d). */
  appliedLoanAmount?: string;
}

// ----- Financial impact (PRD §27, P3 — moved from UI phase, F9) -----

export interface FinancialImpactParams {
  purchasePrice: string;
  downPayment: string;
  /** Optional explicit remaining-savings figure; derived from the plan's
   * remaining account balances when omitted (display helper). */
  savingsRemaining?: string;
}

export interface FinancialImpact {
  availableCash: string;
  downPaymentFunded: string;
  downPaymentShortfall: string;
  loanAmountNeeded: string;
  projectedMonthlyPayment: string;
  projectedTotalInterest: string;
  withdrawalCost: string;
  netWorth: string;
}

// ----- House purchase planner (PRD §28, P5) -----

/**
 * Full §28 planner inputs — extends the persisted P4 `HousePlanCore` slice
 * (store `version: 3`, F3). All money fields are decimal strings; dates are
 * ISO strings; rates are plain percentages per annum.
 */
export interface HousePlanInputs extends HousePlanCore {
  purchaseDate: string;
  mortgage: { termYears: number; interestRate: number; repaymentMethod: RepaymentMethod };
  /** Decimal string — cash on hand today, available toward the down payment. */
  currentCash: string;
  expectedBonus?: { amount: string; date: string };
  salaryIncrease?: { amount: string; effectiveDate: string };
  /** F15a — a simple appreciating balance that feeds net worth, never cash. */
  investmentPortfolio?: { balance: string; annualReturnPct: number };
  monthlyIncome: string;
  monthlyExpenses: string;
  /** Months of `monthlyExpenses` treated as the minimum safe cash buffer
   * (defaults to 6 when omitted — see house-purchase-engine.ts). */
  emergencyFundMonths?: number;
  /** Projection length in months; hard-capped at 600 (validator + form). */
  horizonMonths: number;
}

/** One month of the §28 cash-flow + net-worth projection. */
export interface CashFlowRow {
  month: number;
  date: string;
  opening: string;
  salary: string;
  bonus: string;
  /** F2a — withdrawal-plan cash credited as an explicit inflow in the
   * purchase month (never a phantom deficit from an "invisible" funding source). */
  withdrawalProceeds: string;
  /** F2b — matured deposits from the POST-withdrawal account set only; a
   * partially-withdrawn account credits the maturity value of its REMAINING
   * principal, never its original full principal. Auto-renew accounts NEVER
   * appear here (M-3) — they roll over automatically (no cash arrives); their
   * value stays held and only shows up in `netWorth`. */
  depositMaturities: string;
  /** Periodic interest payouts (monthly/quarterly payout accounts only). */
  depositInterest: string;
  /** Display-only — the portfolio's growth this month; NOT part of the cash
   * ledger (illiquid), only feeds the `netWorth` column. */
  investmentGrowth: string;
  downPayment: string;
  loanPayment: string;
  livingExpenses: string;
  closing: string;
  netWorth: string;
  isDeficit: boolean;
}

export interface RecommendedAction {
  date: string;
  action: string;
}

export interface HousePurchasePlan {
  cashFlow: CashFlowRow[];
  loanTimeline: Schedule;
  withdrawalPlan: WithdrawalPlan;
  actions: RecommendedAction[];
  feasible: boolean;
  deficitMonths: number[];
}
