import type { Schedule } from "@/lib/loan-engine";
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

function toCsv(headers: string[], rows: (string | number)[][]): string {
  const escape = (v: string | number): string => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers, ...rows]
    .map((r) => r.map(escape).join(","))
    .join("\n");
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
