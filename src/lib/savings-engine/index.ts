/**
 * Public surface of the savings engine — a pure, framework-free financial
 * library (PRD §21, §23–28). UI/store/other engines import ONLY from here.
 * No module under savings-engine/ may import from `react`/`next`.
 *
 * Dependency direction is one-way: savings-engine → loan-engine leaf modules
 * (decimal-config, money, date). loan-engine NEVER imports savings-engine.
 */
export * from "./types";
export * from "./term-deposit-engine";
export * from "./early-withdrawal-engine";
export * from "./withdrawal-optimizer";
export * from "./cash-requirement-engine";
export * from "./financial-impact";
export * from "./house-purchase-engine";
