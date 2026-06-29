import { describe, it, expect } from "vitest";
import { exportStateJson, parseStateJson, ImportError } from "./json-state";
import { scheduleToCsv } from "./csv-export";
import { generateBaseline } from "@/lib/loan-engine";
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
});

describe("csv-export", () => {
  it("emits a header row + one row per schedule month", () => {
    const csv = scheduleToCsv(generateBaseline(config));
    const lines = csv.split("\n");
    expect(lines[0]).toContain("Month");
    expect(lines.length).toBe(241); // header + 240 months
  });
});
