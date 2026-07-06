import { describe, it, expect } from "vitest";
import { normalizePersistedState } from "./normalize-persisted-state";
import { DEFAULT_CONFIG, DEFAULT_INVESTMENT, DEFAULT_HOUSE_PLAN } from "./default-loan";
import type { PersistedState } from "./use-loan-store";

const fallback: PersistedState = {
  config: DEFAULT_CONFIG,
  extras: [],
  scenarios: [{ id: "baseline", name: "No repayment", strategy: { type: "none" } }],
  activeScenarioId: null,
  investmentParams: DEFAULT_INVESTMENT,
  savingsAccounts: [],
  cashRequirements: [],
  housePlan: DEFAULT_HOUSE_PLAN,
};

const validAccount = {
  id: "a1",
  principal: "100000000",
  interestRate: 6,
  depositDate: "2026-01-01",
  maturityDate: "2027-01-01",
  interestPayout: "at-maturity" as const,
  autoRenew: false,
  earlyWithdrawalRule: { kind: "lose-all-interest" as const },
};

describe("normalizePersistedState (F3/F4)", () => {
  it("defaults every slice for a legacy v1 persisted object (no savings fields at all)", () => {
    const { state, changed } = normalizePersistedState(
      { config: DEFAULT_CONFIG, extras: [], scenarios: fallback.scenarios } as Partial<PersistedState>,
      fallback,
    );
    expect(state.savingsAccounts).toEqual([]);
    expect(state.cashRequirements).toEqual([]);
    expect(state.housePlan).toEqual(DEFAULT_HOUSE_PLAN);
    expect(changed).toBe(false);
  });

  it("handles a null/undefined persisted object (first-ever load)", () => {
    const { state } = normalizePersistedState(null, fallback);
    expect(state).toEqual(fallback);
  });

  it("coerces an invalid config.startDate to today and flags changed", () => {
    const { state, changed } = normalizePersistedState(
      { ...fallback, config: { ...DEFAULT_CONFIG, startDate: "not-a-date" } },
      fallback,
    );
    expect(changed).toBe(true);
    expect(state.config.startDate).not.toBe("not-a-date");
  });

  it("clamps an absurdly large persisted config.termYears to 50 (F10 High, H-1)", () => {
    const { state, changed } = normalizePersistedState(
      { ...fallback, config: { ...DEFAULT_CONFIG, termYears: 1e9 } },
      fallback,
    );
    expect(state.config.termYears).toBe(50);
    expect(changed).toBe(true);
  });

  it("clamps a persisted config.amount above MAX_AMOUNT down to MAX_AMOUNT (F10 High, H-1)", () => {
    const { state, changed } = normalizePersistedState(
      { ...fallback, config: { ...DEFAULT_CONFIG, amount: "1000000000000000000" } },
      fallback,
    );
    expect(state.config.amount).toBe("1000000000000000"); // 1e15
    expect(changed).toBe(true);
  });

  it("coerces a non-numeric persisted config.amount to 0 (F10 High, H-1)", () => {
    const { state, changed } = normalizePersistedState(
      { ...fallback, config: { ...DEFAULT_CONFIG, amount: "abc" as unknown as string } },
      fallback,
    );
    expect(state.config.amount).toBe("0");
    expect(changed).toBe(true);
  });

  it("keeps a valid config.termYears/amount untouched", () => {
    const { state, changed } = normalizePersistedState(
      { ...fallback, config: { ...DEFAULT_CONFIG, termYears: 20, amount: "1000000000" } },
      fallback,
    );
    expect(state.config.termYears).toBe(20);
    expect(state.config.amount).toBe("1000000000");
    expect(changed).toBe(false);
  });

  it("keeps a valid savings account untouched", () => {
    const { state, changed } = normalizePersistedState(
      { ...fallback, savingsAccounts: [validAccount] },
      fallback,
    );
    expect(state.savingsAccounts).toEqual([validAccount]);
    expect(changed).toBe(false);
  });

  it("drops a savings account with an invalid maturityDate", () => {
    const bad = { ...validAccount, maturityDate: "not-a-date" };
    const { state, changed } = normalizePersistedState(
      { ...fallback, savingsAccounts: [validAccount, bad] },
      fallback,
    );
    expect(state.savingsAccounts).toEqual([validAccount]);
    expect(changed).toBe(true);
  });

  it("drops a savings account whose maturityDate is not after depositDate", () => {
    const bad = { ...validAccount, id: "a2", depositDate: "2027-01-01", maturityDate: "2027-01-01" };
    const { state, changed } = normalizePersistedState(
      { ...fallback, savingsAccounts: [validAccount, bad] },
      fallback,
    );
    expect(state.savingsAccounts).toEqual([validAccount]);
    expect(changed).toBe(true);
  });

  it("drops a scenario bonus repayment with an invalid date, keeps the rest (F4 High, H-2)", () => {
    const scenarios = [
      {
        id: "s1",
        name: "Bonus",
        strategy: {
          type: "bonus" as const,
          repayments: [
            { id: "r1", date: "2026-12-01", amount: "1000" },
            { id: "r2", date: "not-a-date", amount: "2000" },
          ],
        },
      },
    ];
    const { state, changed } = normalizePersistedState({ ...fallback, scenarios }, fallback);
    expect(state.scenarios).toEqual([
      {
        id: "s1",
        name: "Bonus",
        strategy: {
          type: "bonus",
          repayments: [{ id: "r1", date: "2026-12-01", amount: "1000" }],
        },
      },
    ]);
    expect(changed).toBe(true);
  });

  it("keeps scenarios with no repayments (or all-valid repayments) untouched", () => {
    const { state, changed } = normalizePersistedState(
      { ...fallback, scenarios: fallback.scenarios },
      fallback,
    );
    expect(state.scenarios).toEqual(fallback.scenarios);
    expect(changed).toBe(false);
  });

  it("drops a cash requirement with an invalid requiredByDate", () => {
    const good = { id: "r1", amount: "1000", requiredByDate: "2026-12-01" };
    const bad = { id: "r2", amount: "1000", requiredByDate: "nope" };
    const { state, changed } = normalizePersistedState(
      { ...fallback, cashRequirements: [good, bad] },
      fallback,
    );
    expect(state.cashRequirements).toEqual([good]);
    expect(changed).toBe(true);
  });

  it("per-field defaults a partial housePlan without marking changed", () => {
    const { state, changed } = normalizePersistedState(
      { ...fallback, housePlan: { purchasePrice: "500" } as PersistedState["housePlan"] },
      fallback,
    );
    expect(state.housePlan).toEqual({ ...DEFAULT_HOUSE_PLAN, purchasePrice: "500" });
    expect(changed).toBe(false);
  });

  it("coerces an invalid housePlan.purchaseDate to the default and flags changed (F3/§28)", () => {
    const { state, changed } = normalizePersistedState(
      {
        ...fallback,
        housePlan: { ...DEFAULT_HOUSE_PLAN, purchaseDate: "not-a-date" } as PersistedState["housePlan"],
      },
      fallback,
    );
    expect(state.housePlan.purchaseDate).toBe(DEFAULT_HOUSE_PLAN.purchaseDate);
    expect(changed).toBe(true);
  });

  it("drops an invalid housePlan.expectedBonus.date (keeps the rest of the plan)", () => {
    const { state, changed } = normalizePersistedState(
      {
        ...fallback,
        housePlan: {
          ...DEFAULT_HOUSE_PLAN,
          purchasePrice: "500",
          expectedBonus: { amount: "100", date: "nope" },
        } as PersistedState["housePlan"],
      },
      fallback,
    );
    expect(state.housePlan.expectedBonus).toBeUndefined();
    expect(state.housePlan.purchasePrice).toBe("500");
    expect(changed).toBe(true);
  });

  it("drops an invalid housePlan.salaryIncrease.effectiveDate", () => {
    const { state, changed } = normalizePersistedState(
      {
        ...fallback,
        housePlan: {
          ...DEFAULT_HOUSE_PLAN,
          salaryIncrease: { amount: "100", effectiveDate: "bad" },
        } as PersistedState["housePlan"],
      },
      fallback,
    );
    expect(state.housePlan.salaryIncrease).toBeUndefined();
    expect(changed).toBe(true);
  });

  it("keeps a valid expectedBonus/salaryIncrease untouched", () => {
    const housePlan = {
      ...DEFAULT_HOUSE_PLAN,
      expectedBonus: { amount: "100", date: "2026-12-01" },
      salaryIncrease: { amount: "50", effectiveDate: "2027-01-01" },
    } as PersistedState["housePlan"];
    const { state, changed } = normalizePersistedState({ ...fallback, housePlan }, fallback);
    expect(state.housePlan).toEqual(housePlan);
    expect(changed).toBe(false);
  });

  it("is idempotent (running twice yields the same normalized state)", () => {
    const once = normalizePersistedState({ ...fallback, savingsAccounts: [validAccount] }, fallback);
    const twice = normalizePersistedState(once.state, fallback);
    expect(twice.state).toEqual(once.state);
    expect(twice.changed).toBe(false);
  });
});
