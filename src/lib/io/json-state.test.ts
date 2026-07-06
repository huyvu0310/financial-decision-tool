import { describe, it, expect } from "vitest";
import { exportStateJson, parseStateJson, ImportError } from "./json-state";
import { scheduleToCsv, scenariosToCsv } from "./csv-export";
import { generateBaseline, compareScenarios } from "@/lib/loan-engine";
import type { PersistedState } from "@/store/use-loan-store";
import type { LoanConfig } from "@/lib/loan-engine";

const config: LoanConfig = {
  amount: "1000000000",
  startDate: "2026-01-01",
  termYears: 20,
  repaymentMethod: "emi",
  currency: "VND",
  interest: { type: "fixed", fixedRate: 6.8 },
  penalty: { type: "percent-of-extra", rules: [{ fromYear: 1, value: 0 }] },
  recalcMode: "reduce-term",
};

const state: PersistedState = {
  config,
  extras: [{ id: "a", date: "2027-01-01", amount: "50000000" }],
  scenarios: [{ id: "s", name: "No repayment", strategy: { type: "none" } }],
  activeScenarioId: null,
  investmentParams: { expectedReturn: 10, tax: 0, inflation: 4, horizonYears: 10 },
  savingsAccounts: [
    {
      id: "sv-a",
      name: "Sổ VCB",
      principal: "100000000",
      interestRate: 6,
      depositDate: "2026-01-01",
      maturityDate: "2027-01-01",
      interestPayout: "at-maturity",
      autoRenew: false,
      earlyWithdrawalRule: { kind: "lose-all-interest" },
    },
  ],
  cashRequirements: [
    { id: "req-a", name: "Trả trước nhà", amount: "80000000", requiredByDate: "2026-12-01" },
  ],
  housePlan: {
    purchasePrice: "2000000000",
    downPayment: "400000000",
    downPaymentRequirementId: "req-a",
    purchaseDate: "2026-12-01",
    mortgage: { termYears: 20, interestRate: 7.5, repaymentMethod: "equal-principal" },
    currentCash: "150000000",
    monthlyIncome: "40000000",
    monthlyExpenses: "15000000",
    emergencyFundMonths: 6,
    horizonMonths: 120,
    expectedBonus: { amount: "60000000", date: "2027-01-15" },
    salaryIncrease: { amount: "5000000", effectiveDate: "2027-06-01" },
    investmentPortfolio: { balance: "200000000", annualReturnPct: 8 },
  },
};

describe("json-state import/export", () => {
  it("round-trips state through export → import", () => {
    const json = exportStateJson(state, "2026-06-29T00:00:00Z");
    const back = parseStateJson(json);
    expect(back).toEqual(state);
  });

  it("accepts a bare state object (no envelope)", () => {
    const back = parseStateJson(JSON.stringify(state));
    expect(back.config.amount).toBe("1000000000");
  });

  it("rejects malformed JSON", () => {
    expect(() => parseStateJson("{not json")).toThrow(ImportError);
  });

  it("rejects missing config", () => {
    expect(() => parseStateJson(JSON.stringify({ state: { extras: [] } }))).toThrow(
      ImportError,
    );
  });

  it("rejects a partial config (missing required fields)", () => {
    expect(() =>
      parseStateJson(JSON.stringify({ state: { config: { amount: "1000000" } } })),
    ).toThrow(ImportError);
  });

  it("rejects malformed early-repayment elements", () => {
    const bad = { ...state, extras: [{ foo: "bar" }] };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects malformed scenario elements", () => {
    const bad = { ...state, scenarios: [{ id: "x" }] };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects an invalid config.startDate (F4)", () => {
    const bad = { ...state, config: { ...config, startDate: "not-a-date" } };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(/ISO date/);
  });

  it("rejects an early repayment with an invalid date (F4)", () => {
    const bad = { ...state, extras: [{ id: "a", date: "not-a-date", amount: "1000" }] };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects an absurdly large config.termYears (F10 High, H-1 — DoS via generateSchedule hang)", () => {
    const bad = { ...state, config: { ...config, termYears: 1e9 } };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects a non-numeric config.amount (F10 High, H-1)", () => {
    const bad = { ...state, config: { ...config, amount: "abc" } };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects a config.amount larger than MAX_AMOUNT (F10 High, H-1)", () => {
    const bad = { ...state, config: { ...config, amount: "1000000000000000000" } }; // > 1e15
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects a non-integer config.termYears (F10 High, H-1)", () => {
    const bad = { ...state, config: { ...config, termYears: 20.5 } };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects a scenario bonus repayment with an invalid date (F4 High, H-2)", () => {
    const bad = {
      ...state,
      scenarios: [
        {
          id: "s",
          name: "Bonus",
          strategy: { type: "bonus", repayments: [{ id: "r1", date: "31/12/2026", amount: "1000" }] },
        },
      ],
    };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects a scenario bonus repayment with a non-decimal amount (F4/F10 High, H-2)", () => {
    const bad = {
      ...state,
      scenarios: [
        {
          id: "s",
          name: "Bonus",
          strategy: { type: "bonus", repayments: [{ id: "r1", date: "2026-12-01", amount: "abc" }] },
        },
      ],
    };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("accepts a scenario bonus strategy with valid repayment dates", () => {
    const good = {
      ...state,
      scenarios: [
        {
          id: "s",
          name: "Bonus",
          strategy: { type: "bonus", repayments: [{ id: "r1", date: "2026-12-01", amount: "1000" }] },
        },
      ],
    };
    expect(() => parseStateJson(JSON.stringify(good))).not.toThrow();
  });

  it("rejects a housePlan.downPayment larger than purchasePrice (L-3)", () => {
    const bad = {
      ...state,
      housePlan: { ...state.housePlan, purchasePrice: "100", downPayment: "200" },
    };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });
});

describe("json-state savings/house-plan slices (P4)", () => {
  it("round-trips savingsAccounts, cashRequirements and housePlan", () => {
    const json = exportStateJson(state, "2026-07-06T00:00:00Z");
    const back = parseStateJson(json);
    expect(back.savingsAccounts).toEqual(state.savingsAccounts);
    expect(back.cashRequirements).toEqual(state.cashRequirements);
    expect(back.housePlan).toEqual(state.housePlan);
  });

  it("a legacy v1 file (no savings slices at all) still imports, defaulted (F3)", () => {
    const legacyV1 = { config, extras: state.extras, scenarios: state.scenarios };
    const back = parseStateJson(JSON.stringify(legacyV1));
    expect(back.savingsAccounts).toEqual([]);
    expect(back.cashRequirements).toEqual([]);
    expect(back.housePlan).toEqual({
      purchasePrice: "0",
      downPayment: "0",
      purchaseDate: "2026-01-01",
      mortgage: { termYears: 20, interestRate: 6.8, repaymentMethod: "equal-principal" },
      currentCash: "0",
      monthlyIncome: "0",
      monthlyExpenses: "0",
      emergencyFundMonths: 6,
      horizonMonths: 120,
    });
  });

  it("a v2-era export (P4 fields only, no §28 additions) still imports, merged with §28 defaults (F3)", () => {
    const v2HousePlan = { purchasePrice: "2000000000", downPayment: "400000000" };
    const v2Export = { ...state, housePlan: v2HousePlan };
    const back = parseStateJson(JSON.stringify(v2Export));
    expect(back.housePlan).toMatchObject({
      purchasePrice: "2000000000",
      downPayment: "400000000",
      purchaseDate: "2026-01-01",
      horizonMonths: 120,
    });
  });

  it("rejects a savings account with an invalid maturity date (F4/F10)", () => {
    const bad = {
      ...state,
      savingsAccounts: [{ ...state.savingsAccounts[0], maturityDate: "not-a-date" }],
    };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects a savings account with an oversized principal (F10)", () => {
    const bad = {
      ...state,
      savingsAccounts: [{ ...state.savingsAccounts[0], principal: "1000000000000000000" }],
    };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects a savings account with an out-of-range interest rate (F10)", () => {
    const bad = {
      ...state,
      savingsAccounts: [{ ...state.savingsAccounts[0], interestRate: 9999 }],
    };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects a negative customLostInterest (phantom-money defense, F10)", () => {
    const bad = {
      ...state,
      savingsAccounts: [
        {
          ...state.savingsAccounts[0],
          earlyWithdrawalRule: { kind: "custom", customLostInterest: "-5" },
        },
      ],
    };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects a customLostInterest larger than the full-term interest (F10)", () => {
    const bad = {
      ...state,
      savingsAccounts: [
        {
          ...state.savingsAccounts[0],
          earlyWithdrawalRule: { kind: "custom", customLostInterest: "999999999999" },
        },
      ],
    };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects a savings account where maturityDate is not after depositDate", () => {
    const bad = {
      ...state,
      savingsAccounts: [
        { ...state.savingsAccounts[0], depositDate: "2027-01-01", maturityDate: "2027-01-01" },
      ],
    };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects more than 100 savings accounts (cap, F10)", () => {
    const many = Array.from({ length: 101 }, (_, i) => ({ ...state.savingsAccounts[0], id: `a${i}` }));
    const bad = { ...state, savingsAccounts: many };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects a cash requirement with an invalid requiredByDate (F4)", () => {
    const bad = {
      ...state,
      cashRequirements: [{ ...state.cashRequirements[0], requiredByDate: "not-a-date" }],
    };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects more than 50 cash requirements (cap, F10)", () => {
    const many = Array.from({ length: 51 }, (_, i) => ({ ...state.cashRequirements[0], id: `r${i}` }));
    const bad = { ...state, cashRequirements: many };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects an oversized housePlan.purchasePrice (F10)", () => {
    const bad = { ...state, housePlan: { ...state.housePlan, purchasePrice: "1e30" } };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });
});

describe("json-state house-plan §28 validation (P5)", () => {
  it("rejects an invalid housePlan.purchaseDate", () => {
    const bad = { ...state, housePlan: { ...state.housePlan, purchaseDate: "not-a-date" } };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects an out-of-range housePlan.mortgage.termYears", () => {
    const bad = {
      ...state,
      housePlan: { ...state.housePlan, mortgage: { ...state.housePlan.mortgage, termYears: 99 } },
    };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects an invalid housePlan.mortgage.repaymentMethod", () => {
    const bad = {
      ...state,
      housePlan: {
        ...state.housePlan,
        mortgage: { ...state.housePlan.mortgage, repaymentMethod: "bogus" },
      },
    };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects an out-of-range housePlan.horizonMonths (>600 cap)", () => {
    const bad = { ...state, housePlan: { ...state.housePlan, horizonMonths: 601 } };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects an invalid housePlan.expectedBonus.date", () => {
    const bad = {
      ...state,
      housePlan: { ...state.housePlan, expectedBonus: { amount: "1000", date: "nope" } },
    };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });

  it("rejects an out-of-range housePlan.investmentPortfolio.annualReturnPct", () => {
    const bad = {
      ...state,
      housePlan: {
        ...state.housePlan,
        investmentPortfolio: { balance: "1000", annualReturnPct: 250 },
      },
    };
    expect(() => parseStateJson(JSON.stringify(bad))).toThrow(ImportError);
  });
});

describe("csv-export", () => {
  it("emits a header row + one row per schedule month", () => {
    const csv = scheduleToCsv(generateBaseline(config));
    const lines = csv.split("\n");
    expect(lines[0]).toContain("Month");
    expect(lines.length).toBe(241); // header + 240 months
  });

  it("scenariosToCsv emits a header row + one row per scenario", () => {
    const { results } = compareScenarios(config, [
      { id: "s1", name: "No repayment", strategy: { type: "none" } },
      {
        id: "s2",
        name: "50M/year",
        strategy: { type: "fixed-annual", amount: "50000000" },
      },
    ]);
    const csv = scenariosToCsv(results);
    const lines = csv.split("\n");
    expect(lines[0]).toBe(
      "Name,Total Interest,Total Payment,Total Penalty,Interest Saved,Net Savings,Months Reduced",
    );
    expect(lines.length).toBe(3); // header + 2 scenarios
    expect(lines[1]).toContain("No repayment");
  });

  it("neutralizes a hostile scenario name in the shared toCsv escaper (F10)", () => {
    const { results } = compareScenarios(config, [
      { id: "s1", name: "=HYPERLINK(\"http://x\")", strategy: { type: "none" } },
    ]);
    const csv = scenariosToCsv(results);
    const lines = csv.split("\n");
    // Prefixed with a leading single-quote so a spreadsheet renders it as
    // inert text instead of executing it as a formula (shared escaper, DRY).
    expect(lines[1].startsWith('"\'=HYPERLINK')).toBe(true);
  });

  it("keeps a legitimately negative net-savings cell numeric, not text (M-2)", () => {
    const { results } = compareScenarios(config, [
      { id: "s1", name: "No repayment", strategy: { type: "none" } },
    ]);
    // A strictly-numeric string (optionally negative) cannot be a formula,
    // so the shared escaper exempts it from the leading-quote guard — a
    // negative net-savings figure must stay a real number so it still
    // participates in a spreadsheet's SUM()/chart formulas.
    const csv = scenariosToCsv([
      { ...results[0], savings: { ...results[0].savings, netSavings: "-1" } },
    ]);
    const lines = csv.split("\n");
    const cells = lines[1].split(",");
    expect(cells[5]).toBe("-1"); // "Net Savings" column — numeric, unguarded
  });

  it("still guards a hostile pseudo-numeric cell that merely STARTS with a digit-like trigger (M-2)", () => {
    const { results } = compareScenarios(config, [
      { id: "s1", name: "No repayment", strategy: { type: "none" } },
    ]);
    // "-2+2+cmd|..." starts with "-" (a formula trigger) but is NOT a plain
    // number, so it must still get the leading-quote guard.
    const hostile = "-2+2+cmd|'/c calc'!A1";
    const csv = scenariosToCsv([
      { ...results[0], savings: { ...results[0].savings, netSavings: hostile } },
    ]);
    const lines = csv.split("\n");
    expect(lines[1]).toContain(`'${hostile}`);
  });
});
