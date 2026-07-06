import { isValid, parseISO } from "date-fns";
import { toDec, MAX_AMOUNT } from "@/lib/loan-engine";
import { fullTermDays, simpleInterest } from "@/lib/savings-engine";
import type { SavingsAccount } from "@/lib/savings-engine";
import type { PersistedState } from "@/store/use-loan-store";
import { DEFAULT_HOUSE_PLAN } from "@/store/default-loan";

/**
 * JSON import/export of full app state (PRD §20). Export is a pretty-printed
 * snapshot of all inputs; import validates structure and rejects malformed
 * data so a bad file can never corrupt the store.
 */

export const STATE_FORMAT = "fdp-state";
export const STATE_VERSION = 1;

interface ExportEnvelope {
  format: string;
  version: number;
  exportedAt: string;
  state: PersistedState;
}

/** Serialize state to a downloadable JSON string. `now` is injected (ISO) for testability. */
export function exportStateJson(state: PersistedState, now: string): string {
  const envelope: ExportEnvelope = {
    format: STATE_FORMAT,
    version: STATE_VERSION,
    exportedAt: now,
    state,
  };
  return JSON.stringify(envelope, null, 2);
}

export class ImportError extends Error {}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

const isStr = (v: unknown): v is string => typeof v === "string";
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isBoundedNumber = (v: unknown, min: number, max: number): v is number =>
  isNum(v) && v >= min && v <= max;

/**
 * A string that is both a string AND a valid, parseable ISO date (F4 Critical).
 * `parseDate` in the engine now THROWS on invalid ISO input — every date field
 * accepted from an imported file must be validated here, not just type-checked,
 * or a structurally-valid-but-semantically-bad date would crash the engine the
 * moment a schedule is generated from it.
 */
const isIsoDate = (v: unknown): v is string => isStr(v) && isValid(parseISO(v));

/** A decimal-parseable numeric string (rejects `"abc"`/`""` BEFORE `toDec`, which
 * silently coerces bad input to 0 — an import must REJECT, never silently zero, F10). */
const DECIMAL_STRING_RE = /^-?\d+(\.\d+)?$/;
const isDecimalString = (v: unknown): v is string => isStr(v) && DECIMAL_STRING_RE.test(v);

/** Decimal-string AND numerically within `[min, max]` (F10 — caps unbounded/garbage amounts). */
function isBoundedDecimalString(v: unknown, min: number, max: number): v is string {
  if (!isDecimalString(v)) return false;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max;
}

/**
 * Validate the loan config deeply enough that the engine can never receive a
 * structurally broken object (which would crash the derived useMemo / parseISO).
 */
function validateConfig(config: Record<string, unknown>): void {
  if (!isBoundedDecimalString(config.amount, 0, MAX_AMOUNT)) {
    throw new ImportError("config.amount must be a decimal string within 0…1e15.");
  }
  if (!isIsoDate(config.startDate)) {
    throw new ImportError("config.startDate must be a valid ISO date string.");
  }
  if (
    !isNum(config.termYears) ||
    !Number.isInteger(config.termYears) ||
    config.termYears < 1 ||
    config.termYears > 50
  ) {
    // F10 High (H-1): same cap already enforced for `housePlan.mortgage.termYears`
    // — an unbounded termYears (e.g. imported/tampered `1e9`) would make
    // `generateSchedule` loop that many months and hang the main thread.
    throw new ImportError("config.termYears must be an integer within 1…50.");
  }
  if (config.repaymentMethod !== "emi" && config.repaymentMethod !== "equal-principal") {
    throw new ImportError("config.repaymentMethod is invalid.");
  }
  if (config.recalcMode !== "reduce-term" && config.recalcMode !== "reduce-payment") {
    throw new ImportError("config.recalcMode is invalid.");
  }
  if (!isObject(config.interest) || !isStr(config.currency)) {
    throw new ImportError("config.interest / config.currency are invalid.");
  }
  if (!isObject(config.penalty) || !Array.isArray((config.penalty as { rules?: unknown }).rules)) {
    throw new ImportError("config.penalty.rules must be an array.");
  }
}

/** Each early repayment must have an id, a valid ISO date, and a string amount. */
function validateExtras(extras: unknown[]): void {
  for (const e of extras) {
    if (!isObject(e) || !isStr(e.id) || !isIsoDate(e.date) || !isStr(e.amount)) {
      throw new ImportError(
        "Each early repayment needs id, a valid ISO date, and an amount string.",
      );
    }
  }
}

/**
 * Each scenario must have an id, a name, and a strategy object with a type.
 * F4 High (H-2): the "bonus" strategy's `repayments[]` carries its own dates —
 * these were previously never ISO-validated on import, so a malformed date
 * (e.g. "31/12/2026") could persist and crash `parseDate` (which THROWS by
 * design) the moment the Scenarios tab renders, with no import-time rejection.
 */
function validateScenarios(scenarios: unknown[]): void {
  for (const s of scenarios) {
    if (
      !isObject(s) ||
      !isStr(s.id) ||
      !isStr(s.name) ||
      !isObject(s.strategy) ||
      !isStr((s.strategy as { type?: unknown }).type)
    ) {
      throw new ImportError("Each scenario needs id, name and a strategy with a type.");
    }
    const repayments = (s.strategy as { repayments?: unknown }).repayments;
    if (repayments !== undefined) {
      if (!Array.isArray(repayments)) {
        throw new ImportError("scenario.strategy.repayments must be an array.");
      }
      for (const r of repayments) {
        if (!isObject(r) || !isStr(r.id) || !isIsoDate(r.date) || !isDecimalString(r.amount)) {
          throw new ImportError(
            "Each scenario repayment needs id, a valid ISO date, and a decimal amount string.",
          );
        }
      }
    }
  }
}

const MAX_ACCOUNTS = 100;
const MAX_REQUIREMENTS = 50;
const PAYOUTS = new Set(["at-maturity", "monthly", "quarterly"]);
const RULE_KINDS = new Set(["lose-all-interest", "demand-interest", "fixed-penalty", "custom"]);

/**
 * Domain-aware + bounded validation for term-deposit accounts (F10 High).
 * Every numeric/date field is checked against a business-meaningful range —
 * not just "is it the right JS type" — before it can reach the savings
 * engine, which would otherwise either throw (bad date) or silently produce
 * phantom money (a negative/oversized `customLostInterest`).
 */
function validateSavingsAccounts(accounts: unknown[]): void {
  if (accounts.length > MAX_ACCOUNTS) {
    throw new ImportError(`Tối đa ${MAX_ACCOUNTS} sổ tiết kiệm.`);
  }
  for (const raw of accounts) {
    if (!isObject(raw) || !isStr(raw.id)) {
      throw new ImportError("Mỗi sổ tiết kiệm cần có id hợp lệ.");
    }
    const label = raw.id;
    if (!isBoundedDecimalString(raw.principal, 0, MAX_AMOUNT)) {
      throw new ImportError(`Sổ "${label}": số tiền gốc không hợp lệ hoặc vượt giới hạn.`);
    }
    if (!isBoundedNumber(raw.interestRate, 0, 100)) {
      throw new ImportError(`Sổ "${label}": lãi suất phải trong khoảng 0–100%.`);
    }
    if (!isIsoDate(raw.depositDate) || !isIsoDate(raw.maturityDate)) {
      throw new ImportError(`Sổ "${label}": ngày gửi/đáo hạn không hợp lệ.`);
    }
    if (!(raw.maturityDate > raw.depositDate)) {
      throw new ImportError(`Sổ "${label}": ngày đáo hạn phải sau ngày gửi.`);
    }
    if (!PAYOUTS.has(raw.interestPayout as string)) {
      throw new ImportError(`Sổ "${label}": kỳ trả lãi không hợp lệ.`);
    }
    if (typeof raw.autoRenew !== "boolean") {
      throw new ImportError(`Sổ "${label}": autoRenew phải là boolean.`);
    }
    const rule = raw.earlyWithdrawalRule;
    if (!isObject(rule) || !RULE_KINDS.has(rule.kind as string)) {
      throw new ImportError(`Sổ "${label}": quy tắc rút sớm không hợp lệ.`);
    }
    if (rule.demandRate !== undefined && !isBoundedNumber(rule.demandRate, 0, 100)) {
      throw new ImportError(`Sổ "${label}": demandRate phải trong khoảng 0–100%.`);
    }
    if (
      rule.kind === "fixed-penalty" &&
      rule.fixedPenaltyPercent !== undefined &&
      !isBoundedNumber(rule.fixedPenaltyPercent, 0, 100)
    ) {
      throw new ImportError(`Sổ "${label}": fixedPenaltyPercent phải trong khoảng 0–100%.`);
    }
    if (rule.kind === "custom") {
      if (!isBoundedDecimalString(rule.customLostInterest, 0, MAX_AMOUNT)) {
        throw new ImportError(
          `Sổ "${label}": customLostInterest phải là số thập phân không âm.`,
        );
      }
      // Cap at the account's own expected full-term interest — a custom lost
      // amount larger than that is phantom money, never economically real.
      const account = raw as unknown as SavingsAccount;
      const maxLostInterest = simpleInterest(
        toDec(account.principal),
        account.interestRate,
        fullTermDays(account),
      );
      if (toDec(rule.customLostInterest as string).greaterThan(maxLostInterest)) {
        throw new ImportError(
          `Sổ "${label}": customLostInterest vượt quá lãi trọn kỳ hạn dự kiến.`,
        );
      }
    }
  }
}

/** Domain-aware + bounded validation for §24 cash requirements (F10). */
function validateCashRequirements(requirements: unknown[]): void {
  if (requirements.length > MAX_REQUIREMENTS) {
    throw new ImportError(`Tối đa ${MAX_REQUIREMENTS} nhu cầu tiền mặt.`);
  }
  for (const raw of requirements) {
    if (!isObject(raw) || !isStr(raw.id)) {
      throw new ImportError("Mỗi nhu cầu tiền mặt cần có id hợp lệ.");
    }
    if (raw.name !== undefined && !isStr(raw.name)) {
      throw new ImportError(`Nhu cầu "${raw.id}": name phải là chuỗi.`);
    }
    if (!isBoundedDecimalString(raw.amount, 0, MAX_AMOUNT)) {
      throw new ImportError(`Nhu cầu "${raw.id}": amount không hợp lệ hoặc vượt giới hạn.`);
    }
    if (!isIsoDate(raw.requiredByDate)) {
      throw new ImportError(`Nhu cầu "${raw.id}": requiredByDate không hợp lệ.`);
    }
  }
}

const REPAYMENT_METHODS = new Set(["emi", "equal-principal"]);

/** Domain-aware + bounded validation for the full §28 house-plan slice (F10,
 * extended P5 — the P4 fields below are unchanged; §28 additions follow). */
function validateHousePlan(housePlan: Record<string, unknown>): void {
  if (!isBoundedDecimalString(housePlan.purchasePrice, 0, MAX_AMOUNT)) {
    throw new ImportError("housePlan.purchasePrice không hợp lệ hoặc vượt giới hạn.");
  }
  if (!isBoundedDecimalString(housePlan.downPayment, 0, MAX_AMOUNT)) {
    throw new ImportError("housePlan.downPayment không hợp lệ hoặc vượt giới hạn.");
  }
  // L-3: down payment can never exceed the purchase price (engine already
  // clamps `loanAmountNeeded` at 0, but importing/persisting the inconsistency
  // is a cosmetic-but-avoidable bug — reject it at the boundary instead).
  if (toDec(housePlan.downPayment as string).greaterThan(toDec(housePlan.purchasePrice as string))) {
    throw new ImportError("housePlan.downPayment không được vượt quá purchasePrice.");
  }
  if (
    housePlan.downPaymentRequirementId !== undefined &&
    !isStr(housePlan.downPaymentRequirementId)
  ) {
    throw new ImportError("housePlan.downPaymentRequirementId phải là chuỗi.");
  }
  for (const key of ["preApplyLoanAmount", "appliedLoanAmount"] as const) {
    const v = housePlan[key];
    if (v !== undefined && !isBoundedDecimalString(v, 0, MAX_AMOUNT)) {
      throw new ImportError(`housePlan.${key} không hợp lệ hoặc vượt giới hạn.`);
    }
  }

  // ----- §28 (P5) -----
  if (!isIsoDate(housePlan.purchaseDate)) {
    throw new ImportError("housePlan.purchaseDate không hợp lệ.");
  }
  if (!isBoundedDecimalString(housePlan.currentCash, 0, MAX_AMOUNT)) {
    throw new ImportError("housePlan.currentCash không hợp lệ hoặc vượt giới hạn.");
  }
  if (!isBoundedDecimalString(housePlan.monthlyIncome, 0, MAX_AMOUNT)) {
    throw new ImportError("housePlan.monthlyIncome không hợp lệ hoặc vượt giới hạn.");
  }
  if (!isBoundedDecimalString(housePlan.monthlyExpenses, 0, MAX_AMOUNT)) {
    throw new ImportError("housePlan.monthlyExpenses không hợp lệ hoặc vượt giới hạn.");
  }
  if (!isBoundedNumber(housePlan.horizonMonths, 1, 600)) {
    throw new ImportError("housePlan.horizonMonths phải trong khoảng 1–600.");
  }
  if (
    housePlan.emergencyFundMonths !== undefined &&
    !isBoundedNumber(housePlan.emergencyFundMonths, 0, 60)
  ) {
    throw new ImportError("housePlan.emergencyFundMonths phải trong khoảng 0–60.");
  }

  const mortgage = housePlan.mortgage;
  if (!isObject(mortgage)) throw new ImportError("housePlan.mortgage phải là object.");
  if (!isBoundedNumber(mortgage.termYears, 1, 50)) {
    throw new ImportError("housePlan.mortgage.termYears phải trong khoảng 1–50.");
  }
  if (!isBoundedNumber(mortgage.interestRate, 0, 100)) {
    throw new ImportError("housePlan.mortgage.interestRate phải trong khoảng 0–100%.");
  }
  if (!REPAYMENT_METHODS.has(mortgage.repaymentMethod as string)) {
    throw new ImportError("housePlan.mortgage.repaymentMethod không hợp lệ.");
  }

  if (housePlan.expectedBonus !== undefined) {
    const bonus = housePlan.expectedBonus;
    if (
      !isObject(bonus) ||
      !isBoundedDecimalString(bonus.amount, 0, MAX_AMOUNT) ||
      !isIsoDate(bonus.date)
    ) {
      throw new ImportError("housePlan.expectedBonus không hợp lệ.");
    }
  }

  if (housePlan.salaryIncrease !== undefined) {
    const raise = housePlan.salaryIncrease;
    if (
      !isObject(raise) ||
      !isBoundedDecimalString(raise.amount, 0, MAX_AMOUNT) ||
      !isIsoDate(raise.effectiveDate)
    ) {
      throw new ImportError("housePlan.salaryIncrease không hợp lệ.");
    }
  }

  if (housePlan.investmentPortfolio !== undefined) {
    const portfolio = housePlan.investmentPortfolio;
    if (
      !isObject(portfolio) ||
      !isBoundedDecimalString(portfolio.balance, 0, MAX_AMOUNT) ||
      !isBoundedNumber(portfolio.annualReturnPct, 0, 100)
    ) {
      throw new ImportError("housePlan.investmentPortfolio không hợp lệ.");
    }
  }
}

/**
 * Parse + validate an imported JSON string into PersistedState.
 * Accepts both the wrapped envelope and a bare state object. Throws ImportError
 * with a user-facing message on any structural problem.
 */
export function parseStateJson(text: string): PersistedState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ImportError("File is not valid JSON.");
  }

  const candidate: unknown = isObject(parsed) && "state" in parsed ? parsed.state : parsed;
  if (!isObject(candidate)) throw new ImportError("Missing state object.");

  const {
    config,
    extras,
    scenarios,
    investmentParams,
    savingsAccounts,
    cashRequirements,
    housePlan,
  } = candidate as Record<string, unknown>;

  if (!isObject(config)) throw new ImportError("Invalid or missing loan config.");
  validateConfig(config as Record<string, unknown>);

  if (extras !== undefined && !Array.isArray(extras)) {
    throw new ImportError("`extras` must be an array.");
  }
  if (Array.isArray(extras)) validateExtras(extras);

  if (scenarios !== undefined && !Array.isArray(scenarios)) {
    throw new ImportError("`scenarios` must be an array.");
  }
  if (Array.isArray(scenarios)) validateScenarios(scenarios);

  if (investmentParams !== undefined && !isObject(investmentParams)) {
    throw new ImportError("`investmentParams` must be an object.");
  }

  // Legacy (v1) files never had these three slices — default them so an old
  // export/import still round-trips cleanly (F3).
  if (savingsAccounts !== undefined && !Array.isArray(savingsAccounts)) {
    throw new ImportError("`savingsAccounts` must be an array.");
  }
  if (Array.isArray(savingsAccounts)) validateSavingsAccounts(savingsAccounts);

  if (cashRequirements !== undefined && !Array.isArray(cashRequirements)) {
    throw new ImportError("`cashRequirements` must be an array.");
  }
  if (Array.isArray(cashRequirements)) validateCashRequirements(cashRequirements);

  // Merge with defaults BEFORE validating (F3): an old v2-era export only had
  // the P4 §27 fields, and must still import cleanly rather than fail on the
  // now-required §28 additions — merging first validates the FULL effective
  // object while still rejecting genuinely bad/out-of-bound values.
  let mergedHousePlan: Record<string, unknown> | undefined;
  if (housePlan !== undefined) {
    if (!isObject(housePlan)) throw new ImportError("`housePlan` must be an object.");
    mergedHousePlan = { ...DEFAULT_HOUSE_PLAN, ...housePlan };
    validateHousePlan(mergedHousePlan);
  }

  return {
    config: (config as unknown) as PersistedState["config"],
    extras: (extras as PersistedState["extras"]) ?? [],
    scenarios: (scenarios as PersistedState["scenarios"]) ?? [],
    activeScenarioId:
      (candidate as { activeScenarioId?: string | null }).activeScenarioId ?? null,
    investmentParams: ((investmentParams as unknown) as PersistedState["investmentParams"]) ?? {
      expectedReturn: 10,
      tax: 0,
      inflation: 4,
      horizonYears: 10,
    },
    savingsAccounts: (savingsAccounts as PersistedState["savingsAccounts"]) ?? [],
    cashRequirements: (cashRequirements as PersistedState["cashRequirements"]) ?? [],
    housePlan: (mergedHousePlan as unknown as PersistedState["housePlan"]) ?? DEFAULT_HOUSE_PLAN,
  };
}
