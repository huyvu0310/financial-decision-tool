import { Decimal } from "./decimal-config";
import type { InvestmentParams, LoanConfig, Schedule } from "./types";
import { fromDec, toDec, ZERO } from "./money";
import { generateBaseline, generateSchedule } from "./loan-engine";

/**
 * Investment engine (PRD §18).
 * Compares repaying the loan early vs investing the same money. Net worth is
 * framed as (investment value − loan balance) at the horizon; the common
 * property/base loan cancels out, so the comparison reduces to "interest saved −
 * penalty" vs "after-tax investment gain". Pure.
 */

/** Outstanding balance at a given 1-based month (0 if the loan has ended). */
function balanceAtMonth(schedule: Schedule, month: number): Decimal {
  if (schedule.rows.length === 0) return ZERO;
  if (month >= schedule.rows.length) {
    return toDec(schedule.rows[schedule.rows.length - 1].endingPrincipal);
  }
  const row = schedule.rows[month - 1];
  return row ? toDec(row.endingPrincipal) : ZERO;
}

/** Interest paid up to (and including) a given month. */
function interestUpTo(schedule: Schedule, month: number): Decimal {
  let acc = ZERO;
  for (let i = 0; i < Math.min(month, schedule.rows.length); i++) {
    acc = acc.plus(toDec(schedule.rows[i].interest));
  }
  return acc;
}

export interface RepayVsInvestSide {
  interestPaid: string;
  investmentGain: string;
  loanBalance: string;
  netWorth: string;
}

export interface RepayVsInvest {
  repay: RepayVsInvestSide;
  invest: RepayVsInvestSide;
  recommendation: "repay" | "invest";
  rationale: string;
}

export function compareRepayVsInvest(
  config: LoanConfig,
  amount: string,
  params: InvestmentParams,
): RepayVsInvest {
  const months = Math.max(1, Math.round(params.horizonYears * 12));
  const afterTax = new Decimal(params.expectedReturn)
    .div(100)
    .times(new Decimal(1).minus(new Decimal(params.tax).div(100)));

  const baseline = generateBaseline(config);
  const optimized = generateSchedule(config, [
    { id: "repay-now", date: config.startDate, amount },
  ]);

  // Repay path: money goes into the loan (penalty incurred), no investment.
  const loanBalanceRepay = balanceAtMonth(optimized, months);
  const interestRepay = interestUpTo(optimized, months);
  const penaltyPaid = toDec(optimized.totals.totalPenalty);
  const netWorthRepay = loanBalanceRepay.negated().minus(penaltyPaid);

  // Invest path: loan runs its baseline course, money compounds at after-tax rate.
  const principal = toDec(amount);
  const growth = afterTax.plus(1).pow(params.horizonYears);
  const investmentValue = principal.times(growth);
  const investmentGain = investmentValue.minus(principal);
  const loanBalanceInvest = balanceAtMonth(baseline, months);
  const interestInvest = interestUpTo(baseline, months);
  const netWorthInvest = investmentValue.minus(loanBalanceInvest);

  const recommendation = netWorthRepay.gte(netWorthInvest) ? "repay" : "invest";
  const diff = netWorthRepay.minus(netWorthInvest).abs();
  const rationale =
    recommendation === "repay"
      ? `Repaying yields ${fromDec(diff)} more net worth at the ${params.horizonYears}y horizon (interest saved beats after-tax return of ${params.expectedReturn}%).`
      : `Investing yields ${fromDec(diff)} more net worth at the ${params.horizonYears}y horizon (after-tax return of ${params.expectedReturn}% beats the loan rate).`;

  return {
    repay: {
      interestPaid: fromDec(interestRepay),
      investmentGain: "0",
      loanBalance: fromDec(loanBalanceRepay),
      netWorth: fromDec(netWorthRepay),
    },
    invest: {
      interestPaid: fromDec(interestInvest),
      investmentGain: fromDec(investmentGain),
      loanBalance: fromDec(loanBalanceInvest),
      netWorth: fromDec(netWorthInvest),
    },
    recommendation,
    rationale,
  };
}
