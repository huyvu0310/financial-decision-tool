import { Decimal } from "./decimal-config";
import type {
  EarlyRepayment,
  LoanConfig,
  Savings,
  Scenario,
  Schedule,
  ScheduleTotals,
  Strategy,
} from "./types";
import { toDec } from "./money";
import { addMonthsISO } from "./date";
import { generateBaseline, generateSchedule } from "./loan-engine";
import { breakEven, computeSavings } from "./metrics-engine";

/**
 * Scenario engine (PRD §14, §17).
 * Turns a repayment strategy into concrete early repayments, runs scenarios, and
 * compares them side-by-side. Also hosts the recommendation logic (PRD §17). Pure.
 */

/** Materialize a strategy into early repayments for the given loan. */
export function buildRepayments(
  strategy: Strategy,
  config: LoanConfig,
): EarlyRepayment[] {
  const totalMonths = Math.round(config.termYears * 12);
  const out: EarlyRepayment[] = [];

  switch (strategy.type) {
    case "none":
      return [];

    case "fixed-annual": {
      const amount = strategy.amount ?? "0";
      if (toDec(amount).lte(0)) return [];
      for (let year = 1; year * 12 <= totalMonths; year++) {
        out.push({
          id: `fixed-${year}`,
          date: addMonthsISO(config.startDate, year * 12),
          amount,
          note: `Annual repayment Y${year}`,
        });
      }
      return out;
    }

    case "bonus":
      return strategy.repayments ?? [];

    case "threshold": {
      const monthly = toDec(strategy.monthlySavings ?? "0");
      const threshold = toDec(strategy.threshold ?? "0");
      if (monthly.lte(0) || threshold.lte(0)) return [];
      let accrued = new Decimal(0);
      for (let m = 1; m <= totalMonths; m++) {
        accrued = accrued.plus(monthly);
        if (accrued.gte(threshold)) {
          out.push({
            id: `threshold-${m}`,
            date: addMonthsISO(config.startDate, m),
            amount: threshold.toFixed(),
            note: `Savings exceeded ${threshold.toFixed()}`,
          });
          accrued = accrued.minus(threshold);
        }
      }
      return out;
    }

    case "lump-after-years": {
      const amount = strategy.amount ?? "0";
      const years = strategy.afterYears ?? 0;
      if (toDec(amount).lte(0) || years <= 0) return [];
      return [
        {
          id: "lump",
          date: addMonthsISO(config.startDate, years * 12),
          amount,
          note: `Lump sum after ${years}y`,
        },
      ];
    }

    default:
      return [];
  }
}

export function runScenario(
  config: LoanConfig,
  strategy: Strategy,
): { schedule: Schedule; repayments: EarlyRepayment[] } {
  const repayments = buildRepayments(strategy, config);
  return { schedule: generateSchedule(config, repayments), repayments };
}

export interface ScenarioResult {
  id: string;
  name: string;
  totals: ScheduleTotals;
  savings: Savings;
}

/** Compare scenarios against the no-repayment baseline (PRD §14). */
export function compareScenarios(
  config: LoanConfig,
  scenarios: Scenario[],
): { baseline: Schedule; results: ScenarioResult[] } {
  const baseline = generateBaseline(config);
  const results = scenarios.map((sc) => {
    const { schedule } = runScenario(config, sc.strategy);
    return {
      id: sc.id,
      name: sc.name,
      totals: schedule.totals,
      savings: computeSavings(baseline, schedule),
    };
  });
  return { baseline, results };
}

// ----- Recommendation (PRD §17) -----
export interface Recommendation {
  recommended: boolean;
  headline: string;
  reasons: string[];
}

/**
 * Generate an early-repayment recommendation from a baseline/optimized pair.
 * Recommends when net savings are positive AND a break-even point exists; flags
 * "penalty too high / break-even too far" otherwise.
 */
export function recommendEarlyRepayment(
  baseline: Schedule,
  optimized: Schedule,
): Recommendation {
  const savings = computeSavings(baseline, optimized);
  const be = breakEven(baseline, optimized);
  const netSavings = toDec(savings.netSavings);
  const penaltyPaid = toDec(savings.penaltyPaid);

  const reasons = [
    `Penalty paid: ${savings.penaltyPaid}`,
    `Interest saved: ${savings.interestSaved}`,
    `Net savings: ${savings.netSavings}`,
    be.months !== null ? `Break-even: ${be.months} months` : `Break-even: never`,
    `Loan shortened by ${savings.monthsReduced} months`,
  ];

  const recommended = netSavings.gt(0) && be.months !== null;
  return {
    recommended,
    headline: recommended
      ? "Early repayment is recommended."
      : penaltyPaid.gt(0) && netSavings.lte(0)
        ? "Early repayment is NOT recommended. Penalty outweighs interest saved."
        : "Early repayment is NOT recommended.",
    reasons,
  };
}
