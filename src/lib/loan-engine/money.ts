import { Decimal } from "./decimal-config";

/**
 * Money helpers — the engine's single arithmetic surface (PRD §3).
 * Everything monetary is a Decimal internally and a string on the wire.
 */

export type DecimalInput = Decimal | string | number;

export const ZERO = new Decimal(0);

/**
 * Shared input-validation bound (F10 — savings-engine, P4): amounts must sit
 * within `[0, MAX_AMOUNT]`. Prevents an unbounded/garbage decimal string
 * (e.g. imported JSON with `principal: "1e300"`) from reaching Decimal with
 * an absurd magnitude and freezing downstream engine loops.
 */
export const MAX_AMOUNT = 1e15;

/** Clamp a plain number into `[min, max]`; NaN clamps to `min` (never NaN out). */
export function clampNumber(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(Math.max(value, min), max);
}

/** Parse any input into a Decimal. Empty/invalid → 0 (engine never sees NaN). */
export function toDec(value: DecimalInput | null | undefined): Decimal {
  if (value === null || value === undefined || value === "") return new Decimal(0);
  try {
    const d = new Decimal(value);
    return d.isNaN() ? new Decimal(0) : d;
  } catch {
    return new Decimal(0);
  }
}

/** Serialize a Decimal to a plain string for storage/JSON. */
export function fromDec(d: Decimal): string {
  return d.toFixed();
}

export const add = (a: DecimalInput, b: DecimalInput): Decimal =>
  toDec(a).plus(toDec(b));
export const sub = (a: DecimalInput, b: DecimalInput): Decimal =>
  toDec(a).minus(toDec(b));
export const mul = (a: DecimalInput, b: DecimalInput): Decimal =>
  toDec(a).times(toDec(b));
export const div = (a: DecimalInput, b: DecimalInput): Decimal => {
  const denom = toDec(b);
  return denom.isZero() ? new Decimal(0) : toDec(a).div(denom);
};

/** Round to 2 decimal places (currency). Half-up via global Decimal config. */
export function roundCurrency(d: Decimal): Decimal {
  return d.toDecimalPlaces(2);
}

/** Clamp a Decimal to a minimum of zero (no negative balances/penalties). */
export function clampZero(d: Decimal): Decimal {
  return d.isNegative() ? new Decimal(0) : d;
}

/** Clamp a Decimal into `[min, max]` (inclusive). Used by savings forms/import
 * validators (F10) to bound amounts without a float round-trip. */
export function clampDecimal(d: Decimal, min: DecimalInput, max: DecimalInput): Decimal {
  const lo = toDec(min);
  const hi = toDec(max);
  if (d.lessThan(lo)) return lo;
  if (d.greaterThan(hi)) return hi;
  return d;
}

/**
 * Format a value for display. VND default (no decimals, grouped).
 * Accepts a currency code; falls back to a plain grouped number if Intl rejects it.
 */
export function formatCurrency(
  value: DecimalInput,
  currency = "VND",
): string {
  const num = toDec(value).toNumber();
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "VND" ? 0 : 2,
    }).format(num);
  } catch {
    return `${new Intl.NumberFormat().format(num)} ${currency}`;
  }
}

/** Format a percentage value (e.g. 6.8 → "6.8%"). */
export function formatPercent(value: number, fractionDigits = 2): string {
  return `${value.toFixed(fractionDigits)}%`;
}

/**
 * Discount a nominal value to real (inflation-adjusted) terms:
 * real = nominal / (1 + inflationPct/100)^years (PRD §18, F13).
 * DISPLAY-ONLY helper — never feeds back into comparison/recommendation logic;
 * a symmetric divisor applied to both sides of a comparison cannot flip a
 * ranking, so this must only be used for what the UI shows the user.
 */
export function toRealValue(
  nominal: DecimalInput,
  inflationPct: number,
  years: number,
): Decimal {
  const factor = new Decimal(1).plus(new Decimal(inflationPct).div(100)).pow(years);
  return factor.isZero() ? toDec(nominal) : toDec(nominal).div(factor);
}

/**
 * Sanitize a user-typed money string into a clean decimal string WITHOUT a
 * float round-trip (preserves precision; honors the engine's Decimal discipline).
 * Strips grouping separators/whitespace. Returns null for non-numeric or negative
 * input so the caller can reject it. The returned string is fed straight to the
 * store/engine — never parseFloat money for storage.
 */
export function sanitizeMoneyInput(raw: string): string | null {
  let cleaned = raw.replace(/[,\s_]/g, "");
  if (cleaned === "") return null;
  // Vietnamese locale uses "." as a thousands separator (e.g. 100.000.000).
  // When dots appear strictly as 3-digit groups, treat them as grouping and strip.
  if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, "");
  }
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  return cleaned;
}
