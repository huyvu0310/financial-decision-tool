import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type {
  EarlyRepayment,
  InterestConfig,
  InvestmentParams,
  LoanConfig,
  PenaltyConfig,
  Scenario,
} from "@/lib/loan-engine";
import type { SavingsAccount, CashRequirement, HousePlanInputs } from "@/lib/savings-engine";
import { DEFAULT_CONFIG, DEFAULT_INVESTMENT, DEFAULT_HOUSE_PLAN } from "./default-loan";
import { normalizePersistedState } from "./normalize-persisted-state";

/**
 * Single source of truth for all loan + savings INPUTS (PRD §3, §23–27).
 * Derived schedules/metrics are NEVER stored — they are recomputed from
 * inputs via selectors (see use-derived.ts / use-derived-savings.ts), keeping
 * LocalStorage small and free of stale caches.
 */

export interface PersistedState {
  config: LoanConfig;
  extras: EarlyRepayment[];
  scenarios: Scenario[];
  activeScenarioId: string | null;
  investmentParams: InvestmentParams;
  /** §23 term-deposit portfolio (store version 2, P4). */
  savingsAccounts: SavingsAccount[];
  /** §24 future cash needs the portfolio must fund (store version 2, P4). */
  cashRequirements: CashRequirement[];
  /** §28 house-plan slice (store version 3, P5 — extends P4's minimal §27
   * slice) — see savings-engine/types.ts HousePlanCore/HousePlanInputs doc
   * for the P4/P5 split. */
  housePlan: HousePlanInputs;
}

export interface LoanStore extends PersistedState {
  hasHydrated: boolean;
  setHasHydrated: (v: boolean) => void;
  /** Transient: set when rehydrate/migrate had to coerce or drop a malformed
   * persisted date (F4). UI surfaces this once, then the caller clears it. */
  hydrationNotice: string | null;
  setHydrationNotice: (notice: string | null) => void;

  setConfig: (patch: Partial<LoanConfig>) => void;
  updateInterest: (patch: Partial<InterestConfig>) => void;
  updatePenalty: (patch: Partial<PenaltyConfig>) => void;

  addExtra: (extra: Omit<EarlyRepayment, "id">) => void;
  editExtra: (id: string, patch: Partial<EarlyRepayment>) => void;
  removeExtra: (id: string) => void;

  addScenario: (scenario: Omit<Scenario, "id">) => void;
  updateScenario: (id: string, patch: Partial<Scenario>) => void;
  removeScenario: (id: string) => void;
  setActiveScenario: (id: string | null) => void;

  setInvestmentParams: (patch: Partial<InvestmentParams>) => void;

  addSavingsAccount: (account: Omit<SavingsAccount, "id">) => void;
  editSavingsAccount: (id: string, patch: Partial<SavingsAccount>) => void;
  removeSavingsAccount: (id: string) => void;

  addCashRequirement: (requirement: Omit<CashRequirement, "id">) => void;
  editCashRequirement: (id: string, patch: Partial<CashRequirement>) => void;
  removeCashRequirement: (id: string) => void;

  /** Patches the §28 house-plan slice (partial — merges into the existing object). */
  setHousePlan: (patch: Partial<HousePlanInputs>) => void;

  importState: (state: PersistedState) => void;
  resetState: () => void;
}

const newId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `id-${Math.floor(Math.random() * 1e9)}`;

const initialState: PersistedState = {
  config: DEFAULT_CONFIG,
  extras: [],
  scenarios: [
    { id: "baseline", name: "No repayment", strategy: { type: "none" } },
  ],
  activeScenarioId: null,
  investmentParams: DEFAULT_INVESTMENT,
  savingsAccounts: [],
  cashRequirements: [],
  housePlan: DEFAULT_HOUSE_PLAN,
};

export const useLoanStore = create<LoanStore>()(
  persist(
    (set) => ({
      ...initialState,
      hasHydrated: false,
      setHasHydrated: (v) => set({ hasHydrated: v }),
      hydrationNotice: null,
      setHydrationNotice: (notice) => set({ hydrationNotice: notice }),

      setConfig: (patch) =>
        set((s) => ({ config: { ...s.config, ...patch } })),
      updateInterest: (patch) =>
        set((s) => ({ config: { ...s.config, interest: { ...s.config.interest, ...patch } } })),
      updatePenalty: (patch) =>
        set((s) => ({ config: { ...s.config, penalty: { ...s.config.penalty, ...patch } } })),

      addExtra: (extra) =>
        set((s) => ({ extras: [...s.extras, { ...extra, id: newId() }] })),
      editExtra: (id, patch) =>
        set((s) => ({
          extras: s.extras.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        })),
      removeExtra: (id) =>
        set((s) => ({ extras: s.extras.filter((e) => e.id !== id) })),

      addScenario: (scenario) =>
        set((s) => ({ scenarios: [...s.scenarios, { ...scenario, id: newId() }] })),
      updateScenario: (id, patch) =>
        set((s) => ({
          scenarios: s.scenarios.map((sc) => (sc.id === id ? { ...sc, ...patch } : sc)),
        })),
      removeScenario: (id) =>
        set((s) => ({
          scenarios: s.scenarios.filter((sc) => sc.id !== id),
          activeScenarioId: s.activeScenarioId === id ? null : s.activeScenarioId,
        })),
      setActiveScenario: (id) => set({ activeScenarioId: id }),

      setInvestmentParams: (patch) =>
        set((s) => ({ investmentParams: { ...s.investmentParams, ...patch } })),

      addSavingsAccount: (account) =>
        set((s) => ({ savingsAccounts: [...s.savingsAccounts, { ...account, id: newId() }] })),
      editSavingsAccount: (id, patch) =>
        set((s) => ({
          savingsAccounts: s.savingsAccounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
        })),
      removeSavingsAccount: (id) =>
        set((s) => ({ savingsAccounts: s.savingsAccounts.filter((a) => a.id !== id) })),

      addCashRequirement: (requirement) =>
        set((s) => ({
          cashRequirements: [...s.cashRequirements, { ...requirement, id: newId() }],
        })),
      editCashRequirement: (id, patch) =>
        set((s) => ({
          cashRequirements: s.cashRequirements.map((r) => (r.id === id ? { ...r, ...patch } : r)),
        })),
      removeCashRequirement: (id) =>
        set((s) => ({
          cashRequirements: s.cashRequirements.filter((r) => r.id !== id),
          // Un-bind the down-payment requirement if it was just deleted, so
          // §27 never points at a dangling id (F9).
          housePlan:
            s.housePlan.downPaymentRequirementId === id
              ? { ...s.housePlan, downPaymentRequirementId: undefined }
              : s.housePlan,
        })),

      setHousePlan: (patch) => set((s) => ({ housePlan: { ...s.housePlan, ...patch } })),

      importState: (state) => set({ ...state }),
      resetState: () => set({ ...initialState }),
    }),
    {
      // KEY STAYS "fdp-state-v1" — never rename; renaming would orphan every
      // existing user's LocalStorage data (F3 Critical). Only `version` bumps.
      name: "fdp-state-v1",
      // v2 (P4) added the minimal §27 housePlan slice; v3 (P5) extends it to
      // the full §28 planner fields (currentCash/bonus/mortgage/horizon/...).
      // `normalizePersistedState` handles BOTH transitions generically via
      // per-field `??=` defaulting against DEFAULT_HOUSE_PLAN (F3) — no
      // version-conditional branch needed here.
      version: 3,
      storage: createJSONStorage(() => localStorage),
      partialize: (s): PersistedState => ({
        config: s.config,
        extras: s.extras,
        scenarios: s.scenarios,
        activeScenarioId: s.activeScenarioId,
        investmentParams: s.investmentParams,
        savingsAccounts: s.savingsAccounts,
        cashRequirements: s.cashRequirements,
        housePlan: s.housePlan,
      }),
      // Normalize on every version migration (v1 → v2 only ADDS slices via
      // `??=` defaults — see normalizePersistedState doc comment, F3/F4).
      migrate: (persisted) =>
        normalizePersistedState(persisted as Partial<PersistedState> | null, initialState).state,
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        // Also normalize on every plain rehydrate (no version change), since
        // `migrate` only runs when the persisted version differs (F4).
        const { state: normalized, changed } = normalizePersistedState(state, initialState);
        if (changed) {
          state.importState(normalized);
          state.setHydrationNotice(
            "Một số dữ liệu đã lưu không hợp lệ (ngày tháng) và đã được đặt lại.",
          );
        }
        state.setHasHydrated(true);
      },
    },
  ),
);
