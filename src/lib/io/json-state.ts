import type { PersistedState } from "@/store/use-loan-store";

/**
 * JSON import/export of full app state (PRD §20). Export is a pretty-printed
 * snapshot of all inputs; import validates structure and rejects malformed data
 * so a bad file can never corrupt the store.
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

/**
 * Validate the loan config deeply enough that the engine can never receive a
 * structurally broken object (which would crash the derived useMemo / parseISO).
 */
function validateConfig(config: Record<string, unknown>): void {
  if (!isStr(config.amount)) throw new ImportError("config.amount must be a string.");
  if (!isStr(config.startDate)) throw new ImportError("config.startDate must be an ISO date string.");
  if (!isNum(config.termYears) || config.termYears <= 0) {
    throw new ImportError("config.termYears must be a positive number.");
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

/** Each early repayment must have an id, an ISO date, and a string amount. */
function validateExtras(extras: unknown[]): void {
  for (const e of extras) {
    if (!isObject(e) || !isStr(e.id) || !isStr(e.date) || !isStr(e.amount)) {
      throw new ImportError("Each early repayment needs id, date and amount strings.");
    }
  }
}

/** Each scenario must have an id, a name, and a strategy object with a type. */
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

  const { config, extras, scenarios, investmentParams } = candidate as Record<
    string,
    unknown
  >;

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
  };
}
