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
import { toDec, sanitizeMoneyInput } from "./money";
import { addMonthsISO, parseDate } from "./date";
import { generateBaseline, generateSchedule } from "./loan-engine";
import { computeSavings } from "./metrics-engine";

/**
 * Scenario engine (PRD §14).
 * Turns a repayment strategy into concrete early repayments, runs scenarios, and
 * compares them side-by-side. Pure. Recommendation logic (PRD §17) lives in
 * `recommendation-engine.ts`.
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

    case "fixed-monthly": {
      // Borrower pays a fixed total each month; the surplus over the bank's
      // scheduled payment becomes extra principal. Reference the no-prepayment
      // baseline for the bank's scheduled amount (PRD §14).
      const target = toDec(strategy.monthlyPayment ?? "0");
      if (target.lte(0)) return [];
      const baseline = generateBaseline(config);
      for (const row of baseline.rows) {
        const surplus = target.minus(toDec(row.scheduledPayment));
        if (surplus.gt("0.005")) {
          out.push({
            id: `monthly-${row.month}`,
            date: row.paymentDate,
            amount: surplus.toFixed(),
            note: `Trả cố định ${target.toFixed()}/tháng`,
          });
        }
      }
      return out;
    }

    case "fixed-annual": {
      const amount = strategy.amount ?? "0";
      if (toDec(amount).lte(0)) return [];
      // Honor the chosen month-of-year (1–12): place each year's payment in
      // that calendar month rather than always at the loan's anniversary.
      // monthOffsetWithinYear is the count of months from the loan's start
      // month to the chosen month, normalized to 1–12 so picking the start
      // month itself preserves the original "anniversary" behavior (12).
      // strategy.month === undefined also preserves the original behavior.
      let monthOffsetWithinYear = 12;
      if (strategy.month !== undefined) {
        const startMonth = parseDate(config.startDate).getMonth() + 1; // 1–12
        const raw = (strategy.month - startMonth + 12) % 12;
        monthOffsetWithinYear = raw === 0 ? 12 : raw;
      }
      for (let year = 1; ; year++) {
        const monthsToAdd = (year - 1) * 12 + monthOffsetWithinYear;
        if (monthsToAdd > totalMonths) break;
        out.push({
          id: `fixed-${year}`,
          date: addMonthsISO(config.startDate, monthsToAdd),
          amount,
          note: `Trả góp hàng năm N${year}`,
        });
      }
      return out;
    }

    case "bonus": {
      // Keep only rows with a date and a positive, parseable amount; sanitize
      // amounts so dot/comma-formatted input (e.g. 100.000.000) is honored.
      const result: EarlyRepayment[] = [];
      for (const r of strategy.repayments ?? []) {
        const clean = sanitizeMoneyInput(r.amount ?? "");
        if (r.date && clean && toDec(clean).gt(0)) {
          result.push({ ...r, amount: clean });
        }
      }
      return result;
    }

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
            note: `Tiết kiệm vượt ${threshold.toFixed()}`,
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
          note: `Trả một lần sau ${years} năm`,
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
