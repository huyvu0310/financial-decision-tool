import { differenceInCalendarDays } from "date-fns";
import { parseDate, toDec, fromDec } from "@/lib/loan-engine";
import { Decimal } from "@/lib/loan-engine/decimal-config";
import type { SavingsAccount } from "./types";

/**
 * Term-deposit interest accrual — Actual/365 SIMPLE interest (PRD §23).
 * Deliberately isolated from loan-engine's monthly-compounding math: term
 * deposits never compound in this domain (research §1.1).
 *
 * Day-count convention (F14): `differenceInCalendarDays` (integer, TZ-safe).
 * Deposit-day EXCLUSIVE, maturity-day INCLUSIVE — i.e. `daysHeld ===
 * fullTermDays` means the account has reached maturity. Callers pass "today"
 * as a date-only ISO string (`toISODate(new Date())`), never a Date with a
 * time-of-day component, to keep this TZ-safe.
 *
 * No `savings-day-count.ts` module (F14) — folded in here per plan.
 */

/**
 * Calendar days from `startISO` to `endISO` (end − start), clamped ≥ 0.
 * Local re-export of the date-fns primitive (loan-engine/date.ts is owned by
 * a parallel phase and not modified here) built on the same `parseDate`
 * leaf helper the loan engine uses, so malformed-ISO handling stays identical.
 */
export function daysBetween(startISO: string, endISO: string): number {
  const days = differenceInCalendarDays(parseDate(endISO), parseDate(startISO));
  return Math.max(0, days);
}

/**
 * Simple interest: `principal × rate% × days / 365`. `days` clamped ≥ 0
 * defensively (callers are expected to have already clamped).
 */
export function simpleInterest(
  principal: Decimal,
  ratePct: number,
  days: number,
): Decimal {
  const safeDays = Math.max(0, days);
  return principal.times(ratePct).dividedBy(100).times(safeDays).dividedBy(365);
}

/** Full contracted term length in days (deposit-exclusive, maturity-inclusive). */
export function fullTermDays(account: SavingsAccount): number {
  return daysBetween(account.depositDate, account.maturityDate);
}

/**
 * Interest accrued from deposit to `asOfISO`, capped at the full-term amount
 * once maturity is reached. Payout mode (`interestPayout`) affects only WHEN
 * this interest is paid out in cash-flow projections, never the total.
 */
export function accruedInterest(account: SavingsAccount, asOfISO: string): Decimal {
  const elapsed = daysBetween(account.depositDate, asOfISO);
  const capped = Math.min(elapsed, fullTermDays(account));
  return simpleInterest(toDec(account.principal), account.interestRate, capped);
}

/** Principal + full-term interest — the value at (or beyond) maturity. */
export function maturityValue(account: SavingsAccount): Decimal {
  const principal = toDec(account.principal);
  return principal.plus(simpleInterest(principal, account.interestRate, fullTermDays(account)));
}

/** String-serializing convenience wrapper around {@link maturityValue}. */
export function maturityValueString(account: SavingsAccount): string {
  return fromDec(maturityValue(account));
}
