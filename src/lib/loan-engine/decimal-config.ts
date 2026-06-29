import Decimal from "decimal.js";

/**
 * Global Decimal.js configuration for the loan engine.
 *
 * All monetary math in the engine MUST go through Decimal to avoid the
 * floating-point precision errors that JS `number` introduces (PRD §3).
 *
 * - precision: 28 significant digits — ample for multi-decade amortization.
 * - rounding: ROUND_HALF_UP — standard financial "round half away from zero".
 *
 * Importing this module configures the shared Decimal constructor as a side
 * effect. The engine's `money.ts` imports it before any arithmetic runs.
 */
Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export { Decimal };
