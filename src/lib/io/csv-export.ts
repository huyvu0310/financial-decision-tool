import type { Schedule, ScenarioResult } from "@/lib/loan-engine";
import {
  cashFlowMonthly,
  interestPaidYearly,
  remainingPrincipalSeries,
} from "@/lib/loan-engine";

/**
 * CSV export (PRD §20). Pure string builders — the browser-side download trigger
 * lives in the UI layer. Values are emitted as raw decimal strings/numbers so the
 * CSV round-trips into spreadsheets without locale formatting.
 */

/**
 * OWASP CSV-injection mitigation (F10 High). Any cell whose text (after
 * `String()`) starts with a formula-trigger character (`=`, `+`, `-`, `@`) or
 * a TAB/CR is prefixed with a leading single-quote so Excel/Sheets renders it
 * as inert text instead of executing it as a formula/DDE payload when the
 * user later opens an exported file containing hostile user-controlled text
 * (account name/bank, requirement purpose, action strings, etc.).
 *
 * Content-based numeric exemption (M-2): a cell matching `SAFE_NUMERIC_RE`
 * (an optionally-negative plain decimal, e.g. "-5000000") CANNOT be a
 * formula, DDE payload, or anything a spreadsheet will execute — any real
 * hostile payload (`=cmd|…`, `-2+3+cmd…`, `@SUM(…)`) fails that regex even
 * though it also starts with a trigger character. Without this exemption
 * every negative money cell (closing balance, net worth — precisely the
 * deficit rows this app's export exists to surface) got prefixed and turned
 * into a text cell that silently drops out of `SUM()`/chart formulas in the
 * destination spreadsheet, which is worse than the injection risk it guards
 * against. Non-numeric cells (names, notes, labels) keep the uniform guard —
 * there is still no reliable type-based carve-out for those.
 */
const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;
const SAFE_NUMERIC_RE = /^-?\d+(\.\d+)?$/;

function escapeCsvCell(v: string | number): string {
  const s = String(v);
  const guarded = FORMULA_TRIGGER_RE.test(s) && !SAFE_NUMERIC_RE.test(s) ? `'${s}` : s;
  return /[",\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

/** Shared CSV builder — reused by every exporter (loan + savings) so the
 * formula-injection guard above is applied in exactly one place (DRY). */
export function toCsv(headers: string[], rows: (string | number)[][]): string {
  return [headers, ...rows].map((r) => r.map(escapeCsvCell).join(",")).join("\n");
}

/** Full repayment schedule → CSV (PRD §8 columns). */
export function scheduleToCsv(schedule: Schedule): string {
  const headers = [
    "Month",
    "Payment Date",
    "Beginning Principal",
    "Interest Rate %",
    "Interest",
    "Principal",
    "Scheduled Payment",
    "Extra Payment",
    "Penalty",
    "Ending Principal",
  ];
  const rows = schedule.rows.map((r) => [
    r.month,
    r.paymentDate,
    r.beginningPrincipal,
    r.interestRate,
    r.interest,
    r.principal,
    r.scheduledPayment,
    r.extraPayment,
    r.penalty,
    r.endingPrincipal,
  ]);
  return toCsv(headers, rows);
}

/** Scenario comparison results → CSV (PRD §20). */
export function scenariosToCsv(results: ScenarioResult[]): string {
  const headers = [
    "Name",
    "Total Interest",
    "Total Payment",
    "Total Penalty",
    "Interest Saved",
    "Net Savings",
    "Months Reduced",
  ];
  const rows = results.map((r) => [
    r.name,
    r.totals.totalInterest,
    r.totals.totalPayment,
    r.totals.totalPenalty,
    r.savings.interestSaved,
    r.savings.netSavings,
    r.savings.monthsReduced,
  ]);
  return toCsv(headers, rows);
}

/** Charts data (PRD §20) flattened into one CSV per chart, concatenated with section headers. */
export function chartsToCsv(baseline: Schedule, optimized: Schedule): string {
  const principal = remainingPrincipalSeries(baseline, optimized);
  const yearly = interestPaidYearly(optimized);
  const cash = cashFlowMonthly(optimized);

  const sections: string[] = [];
  sections.push(
    "# Remaining Principal (original vs optimized)",
    toCsv(
      ["Month", "Label", "Original", "Optimized"],
      principal.map((p) => [p.month, p.label, p.original, p.optimized ?? 0]),
    ),
  );
  sections.push(
    "\n# Interest Paid Yearly",
    toCsv(["Year", "Interest"], yearly.map((y) => [y.year, y.interest])),
  );
  sections.push(
    "\n# Cash Flow Monthly",
    toCsv(
      ["Month", "Label", "Scheduled", "Extra", "Penalty"],
      cash.map((c) => [c.month, c.label, c.scheduled, c.extra, c.penalty]),
    ),
  );
  return sections.join("\n");
}
