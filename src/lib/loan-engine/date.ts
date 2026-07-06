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

/**
 * Parse an ISO date string to a Date. Throws on invalid input (engine
 * determinism, PRD §21) — the engine must never silently substitute "today"
 * for a malformed date, which would corrupt schedules non-deterministically.
 *
 * SAFE ONLY because every entry point that feeds user/persisted data into the
 * engine validates ISO-ness first: import validators (`isIsoDate` in
 * `json-state.ts`), rehydrate/migrate coercion (`normalizePersistedDates` in
 * `use-loan-store.ts`), an app-level error boundary (`src/app/error.tsx`), and
 * lenient display formatters below that never propagate this throw to render.
 */
export function parseDate(iso: string): Date {
  const d = parseISO(iso);
  if (!isValid(d)) throw new Error(`Invalid ISO date: ${iso}`);
  return d;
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

/**
 * Format an ISO date for display as numeric month/year (e.g. "01/2026").
 * LENIENT (F4): a single malformed value must degrade to "—", not crash the
 * whole render — `parseDate` throws, so this must not call it unguarded.
 */
export function formatMonthYear(iso: string): string {
  try {
    return format(parseDate(iso), "MM/yyyy");
  } catch {
    return "—";
  }
}

/** LENIENT (F4) — see `formatMonthYear`. */
export function formatDate(iso: string): string {
  try {
    return format(parseDate(iso), "dd/MM/yyyy");
  } catch {
    return "—";
  }
}
