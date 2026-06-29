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
import { DEFAULT_CONFIG, DEFAULT_INVESTMENT } from "./default-loan";

/**
 * Single source of truth for all loan INPUTS (PRD §3). Derived schedules/metrics
 * are NEVER stored — they are recomputed from inputs via selectors (see
 * use-derived.ts), keeping LocalStorage small and free of stale caches.
 */

export interface PersistedState {
  config: LoanConfig;
  extras: EarlyRepayment[];
  scenarios: Scenario[];
  activeScenarioId: string | null;
  investmentParams: InvestmentParams;
}

export interface LoanStore extends PersistedState {
  hasHydrated: boolean;
  setHasHydrated: (v: boolean) => void;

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
};

export const useLoanStore = create<LoanStore>()(
  persist(
    (set) => ({
      ...initialState,
      hasHydrated: false,
      setHasHydrated: (v) => set({ hasHydrated: v }),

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

      importState: (state) => set({ ...state }),
      resetState: () => set({ ...initialState }),
    }),
    {
      name: "fdp-state-v1",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s): PersistedState => ({
        config: s.config,
        extras: s.extras,
        scenarios: s.scenarios,
        activeScenarioId: s.activeScenarioId,
        investmentParams: s.investmentParams,
      }),
      // migrate stub for future schema versions
      migrate: (persisted) => persisted as PersistedState,
      onRehydrateStorage: () => (state) => state?.setHasHydrated(true),
    },
  ),
);
