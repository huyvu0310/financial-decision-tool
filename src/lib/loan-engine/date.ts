import {
  addMonths as dfAddMonths,
  differenceInCalendarMonths,
  format,
  parseISO,
  isValid,
} from "date-fns";

/**
 * Thin date-fns wrappers used by the engine. Inputs/outputs are ISO strings
 * at the boundary; Date objects are used only internally.
 */

/** Parse an ISO date string to a Date; invalid → today (engine never crashes). */
export function parseDate(iso: string): Date {
  const d = parseISO(iso);
  return isValid(d) ? d : new Date();
}

export function toISODate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/** Add N months to an ISO date, returning an ISO date. */
export function addMonthsISO(iso: string, months: number): string {
  return toISODate(dfAddMonths(parseDate(iso), months));
}

/** Whole calendar months from start to end (end - start). */
export function monthsBetween(startISO: string, endISO: string): number {
  return differenceInCalendarMonths(parseDate(endISO), parseDate(startISO));
}

/** 1-based loan year a date falls in, relative to the loan start (PRD §7). */
export function loanYearOf(startISO: string, dateISO: string): number {
  const months = monthsBetween(startISO, dateISO);
  return Math.floor(months / 12) + 1;
}

/** Format an ISO date for display (e.g. "Jan 2026"). */
export function formatMonthYear(iso: string): string {
  return format(parseDate(iso), "MMM yyyy");
}

export function formatDate(iso: string): string {
  return format(parseDate(iso), "dd/MM/yyyy");
}
