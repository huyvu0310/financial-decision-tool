import { isValid, parseISO } from "date-fns";
import { toISODate, clampNumber, clampDecimal, toDec, fromDec, MAX_AMOUNT } from "@/lib/loan-engine";
import { DEFAULT_HOUSE_PLAN } from "./default-loan";
import type { HousePlanInputs } from "@/lib/savings-engine";
import type { PersistedState } from "./use-loan-store";

/**
 * Coerce-or-drop malformed persisted fields on every rehydrate/migrate
 * (F4 Critical, extended F3 for the P4 savings/house-plan slices).
 *
 * `json-state.ts` validates freshly-IMPORTED JSON, but Zustand's `persist`
 * middleware reads straight from LocalStorage on rehydrate WITHOUT going
 * through that validation — legacy data, manual LocalStorage edits, or a
 * future schema change could leave an invalid ISO date in the store, which
 * would crash the engine the instant `parseDate` (throwing, F4) touches it.
 *
 * This runs on every rehydrate/migrate (idempotent, pure — safe to call
 * repeatedly): an invalid `config.startDate` is coerced to today; a single
 * bad record in `extras` / `savingsAccounts` / `cashRequirements` is DROPPED
 * entirely (never blocks the rest of the collection). `housePlan` (P5's full
 * §28 slice) is per-field defaulted, then its three date fields
 * (`purchaseDate`, `expectedBonus.date`, `salaryIncrease.effectiveDate`) are
 * validated: an invalid `purchaseDate` coerces to the default; an invalid
 * optional sub-object date DROPS just that sub-object (never the whole plan).
 */
const isValidIsoDate = (v: unknown): v is string =>
  typeof v === "string" && isValid(parseISO(v));

export function normalizePersistedState(
  persisted: Partial<PersistedState> | null | undefined,
  fallback: PersistedState,
): { state: PersistedState; changed: boolean } {
  let changed = false;
  const today = toISODate(new Date());

  const baseConfig = persisted?.config ?? fallback.config;
  let config = baseConfig;
  if (!isValidIsoDate(baseConfig.startDate)) {
    config = { ...baseConfig, startDate: today };
    changed = true;
  }
  // F10 High (H-1): clamp termYears/amount defensively on every rehydrate —
  // a tampered LocalStorage value (e.g. termYears: 1e9) would otherwise reach
  // `generateSchedule` and hang the main thread on every reload, and the
  // import validator alone cannot protect against direct LocalStorage edits.
  const safeTermYears = clampNumber(Math.round(Number(config.termYears)) || 1, 1, 50);
  if (safeTermYears !== config.termYears) {
    config = { ...config, termYears: safeTermYears };
    changed = true;
  }
  const safeAmount = fromDec(clampDecimal(toDec(config.amount), 0, MAX_AMOUNT));
  if (safeAmount !== config.amount) {
    config = { ...config, amount: safeAmount };
    changed = true;
  }

  const extrasIn = Array.isArray(persisted?.extras) ? persisted!.extras : [];
  const extras = extrasIn.filter((e) => {
    const ok = !!e && isValidIsoDate(e.date);
    if (!ok) changed = true;
    return ok;
  });

  const accountsIn = Array.isArray(persisted?.savingsAccounts)
    ? persisted!.savingsAccounts
    : [];
  const savingsAccounts = accountsIn.filter((a) => {
    const ok =
      !!a &&
      isValidIsoDate(a.depositDate) &&
      isValidIsoDate(a.maturityDate) &&
      a.maturityDate > a.depositDate;
    if (!ok) changed = true;
    return ok;
  });

  const requirementsIn = Array.isArray(persisted?.cashRequirements)
    ? persisted!.cashRequirements
    : [];
  const cashRequirements = requirementsIn.filter((r) => {
    const ok = !!r && isValidIsoDate(r.requiredByDate);
    if (!ok) changed = true;
    return ok;
  });

  // F4 High (H-2): the "bonus" strategy's `repayments[].date` was never
  // coerced-or-dropped on rehydrate — a malformed date reaching `parseDate`
  // (which throws by design) would crash the Scenarios render on every load,
  // with no in-app recovery short of nuking all persisted data. Drop only
  // the offending repayment rows; keep the rest of the scenario/strategy intact.
  const scenariosIn = Array.isArray(persisted?.scenarios) ? persisted!.scenarios : fallback.scenarios;
  const scenarios = scenariosIn.map((sc) => {
    if (!sc || !sc.strategy || !Array.isArray(sc.strategy.repayments)) return sc;
    const repayments = sc.strategy.repayments;
    const filtered = repayments.filter((r) => {
      const ok = !!r && isValidIsoDate(r.date);
      if (!ok) changed = true;
      return ok;
    });
    if (filtered.length === repayments.length) return sc;
    return { ...sc, strategy: { ...sc.strategy, repayments: filtered } };
  });

  // Per-field `??=`-style default: legacy v1/v2 files (no housePlan, or only
  // P4's minimal §27 fields) hydrate with DEFAULT_HOUSE_PLAN; a
  // partially-shaped object keeps its present fields and fills in the rest.
  let housePlan: HousePlanInputs = {
    ...DEFAULT_HOUSE_PLAN,
    ...(persisted?.housePlan ?? {}),
  };
  if (!isValidIsoDate(housePlan.purchaseDate)) {
    housePlan = { ...housePlan, purchaseDate: DEFAULT_HOUSE_PLAN.purchaseDate };
    changed = true;
  }
  if (housePlan.expectedBonus && !isValidIsoDate(housePlan.expectedBonus.date)) {
    housePlan = { ...housePlan, expectedBonus: undefined };
    changed = true;
  }
  if (housePlan.salaryIncrease && !isValidIsoDate(housePlan.salaryIncrease.effectiveDate)) {
    housePlan = { ...housePlan, salaryIncrease: undefined };
    changed = true;
  }

  return {
    state: {
      config,
      extras,
      scenarios,
      activeScenarioId: persisted?.activeScenarioId ?? null,
      investmentParams: persisted?.investmentParams ?? fallback.investmentParams,
      savingsAccounts,
      cashRequirements,
      housePlan,
    },
    changed,
  };
}
