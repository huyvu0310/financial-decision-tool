/**
 * Domain types for the loan engine (PRD §4–§19).
 *
 * Wire/storage convention: money is a decimal STRING, dates are ISO strings.
 * Inside the engine these are parsed to Decimal/Date; outputs serialize back to
 * strings so they round-trip safely through LocalStorage / JSON (PRD §3, §20).
 * Rates are plain `number` percentages-per-annum (e.g. 6.8 means 6.8% p.a.).
 */

// ----- Loan configuration (PRD §4) -----
export type RepaymentMethod = "emi" | "equal-principal";
export type InterestType = "fixed" | "fixed-then-floating";
export type RecalcMode = "reduce-term" | "reduce-payment";

// ----- Interest configuration (PRD §5) -----
/** A user-editable base-rate change; resolved as a step function by date. */
export interface RateChange {
  effectiveDate: string; // ISO date
  baseRate: number; // % p.a.
}

export interface InterestConfig {
  type: InterestType;
  /** Annual % applied for the whole loan (fixed) or the fixed window. */
  fixedRate: number;
  /** Number of months the fixed rate applies before floating kicks in. */
  fixedMonths?: number;
  /** Floating rate = resolved base rate + margin. */
  margin?: number;
  /** Ordered list of base-rate changes the user maintains. */
  baseRateTimeline?: RateChange[];
}

// ----- Penalty configuration (PRD §7) -----
export type PenaltyType =
  | "percent-of-extra"
  | "percent-of-remaining"
  | "fixed-fee";

/** A penalty band covering loan years [fromYear, toYear]; toYear omitted = open-ended. */
export interface PenaltyRule {
  fromYear: number; // 1-based loan year
  toYear?: number;
  value: number; // percent (for percent-* types) or fixed amount (fixed-fee)
}

export interface PenaltyConfig {
  type: PenaltyType;
  rules: PenaltyRule[];
}

export interface LoanConfig {
  amount: string; // principal, decimal string
  startDate: string; // ISO date
  termYears: number;
  repaymentMethod: RepaymentMethod;
  currency: string; // default "VND"
  interest: InterestConfig;
  penalty: PenaltyConfig;
  recalcMode: RecalcMode;
}

// ----- Early repayment (PRD §9) -----
export interface EarlyRepayment {
  id: string;
  date: string; // ISO date
  amount: string; // decimal string
  note?: string;
}

// ----- Schedule (PRD §8) -----
export interface ScheduleRowFlags {
  rateChange?: boolean;
  extraPayment?: boolean;
  completed?: boolean;
}

export interface ScheduleRow {
  month: number; // 1-based payment index
  paymentDate: string; // ISO date
  beginningPrincipal: string;
  interestRate: number; // % p.a. applied this month
  interest: string;
  principal: string;
  scheduledPayment: string;
  extraPayment: string;
  penalty: string;
  endingPrincipal: string;
  flags?: ScheduleRowFlags;
}

export interface ScheduleTotals {
  totalInterest: string;
  totalPrincipal: string;
  totalPayment: string;
  totalPenalty: string;
  totalExtra: string;
  loanEndDate: string; // ISO date of final payment
  monthCount: number;
}

export interface Schedule {
  rows: ScheduleRow[];
  totals: ScheduleTotals;
}

// ----- Savings comparison (PRD §11) -----
export interface Savings {
  interestSaved: string;
  penaltyPaid: string;
  netSavings: string;
  monthsReduced: number;
  yearsReduced: number;
}

// ----- Scenario management (PRD §14) -----
export type StrategyType =
  | "none"
  | "fixed-monthly"
  | "fixed-annual"
  | "bonus"
  | "threshold"
  | "lump-after-years";

export interface Strategy {
  type: StrategyType;
  /** Recurring/one-off amount, decimal string (fixed-annual, threshold, lump). */
  amount?: string;
  /**
   * Total amount the borrower wants to pay every month (fixed-monthly strategy).
   * The surplus over the bank's scheduled payment each month becomes extra principal.
   */
  monthlyPayment?: string;
  /** Month-of-year (1–12) to apply recurring repayments. */
  month?: number;
  /** Assumed monthly savings accrual for the threshold strategy, decimal string. */
  monthlySavings?: string;
  /** Trigger threshold for the threshold strategy, decimal string. */
  threshold?: string;
  /** Years to wait before the lump-after-years strategy fires. */
  afterYears?: number;
  /** Explicit one-off repayments (bonus strategy). */
  repayments?: EarlyRepayment[];
}

export interface Scenario {
  id: string;
  name: string;
  strategy: Strategy;
}

// ----- Investment comparison (PRD §18) -----
export interface InvestmentParams {
  expectedReturn: number; // % p.a.
  tax: number; // % on investment gains
  inflation: number; // % p.a.
  horizonYears: number;
}
