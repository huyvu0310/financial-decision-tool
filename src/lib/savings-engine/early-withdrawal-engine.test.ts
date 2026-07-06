import { describe, it, expect } from "vitest";
import { earlyWithdrawalResult } from "./early-withdrawal-engine";
import type { SavingsAccount } from "./types";

function makeAccount(overrides: Partial<SavingsAccount> = {}): SavingsAccount {
  return {
    id: "acc-1",
    principal: "500000000",
    interestRate: 6,
    depositDate: "2026-01-01",
    maturityDate: "2026-04-01", // 90-day term
    interestPayout: "at-maturity",
    autoRenew: false,
    earlyWithdrawalRule: { kind: "lose-all-interest" },
    ...overrides,
  };
}

describe("earlyWithdrawalResult — before maturity", () => {
  it("lose-all-interest: full principal back, term interest forfeited", () => {
    const account = makeAccount({ earlyWithdrawalRule: { kind: "lose-all-interest" } });
    const result = earlyWithdrawalResult(account, "2026-01-31"); // 30 days held
    expect(result.withdrawnCash).toBe("500000000");
    expect(Number(result.lostInterest).toFixed(2)).toBe("2465753.42");
    expect(result.penalty).toBe("0");
    expect(result.afterMaturity).toBe(false);
    expect(result.remaining).toBeNull();
  });

  it("demand-interest: lostInterest = (term − demand)% × Pw × daysHeld/365 — hand-computed", () => {
    const account = makeAccount({
      earlyWithdrawalRule: { kind: "demand-interest", demandRate: 0.2 },
    });
    const result = earlyWithdrawalResult(account, "2026-01-31"); // 30 days held
    expect(Number(result.withdrawnCash).toFixed(2)).toBe("500082191.78");
    expect(Number(result.lostInterest).toFixed(2)).toBe("2383561.64");
    expect(result.totalCost).toBe(result.lostInterest);
  });

  it("fixed-penalty: cash = principal + accrued − penalty; lostInterest mirrors penalty", () => {
    const account = makeAccount({
      earlyWithdrawalRule: { kind: "fixed-penalty", fixedPenaltyPercent: 1 },
    });
    const result = earlyWithdrawalResult(account, "2026-01-31"); // 30 days held
    // penalty = 500,000,000 × 1% = 5,000,000; accrued(30d,6%) = 2,465,753.42...
    expect(Number(result.penalty).toFixed(2)).toBe("5000000.00");
    expect(result.lostInterest).toBe(result.penalty);
    expect(Number(result.withdrawnCash).toFixed(2)).toBe("497465753.42");
  });

  it("custom: lostInterest exceeds withdrawable amount ⇒ withdrawnCash clamped ≥ 0", () => {
    const account = makeAccount({
      earlyWithdrawalRule: { kind: "custom", customLostInterest: "600000000" },
    });
    const result = earlyWithdrawalResult(account, "2026-01-31");
    expect(result.lostInterest).toBe("600000000"); // reported as-is (not clamped)
    expect(result.withdrawnCash).toBe("0"); // cash floor is clamped
  });

  it("partial withdrawal splits the account: remaining keeps rate & maturity", () => {
    const account = makeAccount({ earlyWithdrawalRule: { kind: "lose-all-interest" } });
    const result = earlyWithdrawalResult(account, "2026-01-31", "200000000");
    expect(result.withdrawnCash).toBe("200000000");
    expect(result.remaining).not.toBeNull();
    expect(result.remaining?.principal).toBe("300000000");
    expect(result.remaining?.interestRate).toBe(6);
    expect(result.remaining?.maturityDate).toBe("2026-04-01");
  });

  it("F5: withdrawal before the deposit date clamps daysHeld to 0, never throws", () => {
    const account = makeAccount({
      depositDate: "2026-06-01",
      maturityDate: "2026-09-01",
      earlyWithdrawalRule: { kind: "lose-all-interest" },
    });
    expect(() => earlyWithdrawalResult(account, "2026-01-01")).not.toThrow();
    const result = earlyWithdrawalResult(account, "2026-01-01");
    expect(result.withdrawnCash).toBe("500000000");
    expect(result.lostInterest).toBe("0");
  });
});

describe("earlyWithdrawalResult — maturity boundary & after maturity (F14, F7)", () => {
  it("daysHeld === fullTermDays ⇒ afterMaturity true, zero cost (non-auto-renew)", () => {
    const account = makeAccount({ autoRenew: false });
    const result = earlyWithdrawalResult(account, "2026-04-01"); // exactly at maturity
    expect(result.afterMaturity).toBe(true);
    expect(result.totalCost).toBe("0");
    expect(Number(result.withdrawnCash).toFixed(2)).toBe("507397260.27"); // = maturityValue
  });

  it("one day before maturity is NOT afterMaturity", () => {
    const account = makeAccount({ autoRenew: false });
    const result = earlyWithdrawalResult(account, "2026-03-31");
    expect(result.afterMaturity).toBe(false);
  });

  it("auto-renew withdrawn past maturity: priced (never free) + renewalWarning set", () => {
    const account = makeAccount({ autoRenew: true });
    const result = earlyWithdrawalResult(account, "2026-05-01"); // 30 days into renewal
    expect(result.afterMaturity).toBe(true);
    expect(result.renewalWarning).toBeTruthy();
    expect(Number(result.lostInterest)).toBeGreaterThan(0);
    expect(Number(result.totalCost)).toBeGreaterThan(0);
    expect(Number(result.withdrawnCash).toFixed(2)).toBe("507479452.05");
  });

  it("non-auto-renew withdrawn past maturity stays free (F7 scoping)", () => {
    const account = makeAccount({ autoRenew: false });
    const result = earlyWithdrawalResult(account, "2026-05-01");
    expect(result.totalCost).toBe("0");
    expect(result.renewalWarning).toBeUndefined();
  });

  it("L-2: clamps the renewal cost at 0 when demandRate exceeds the term rate (never negative)", () => {
    // demandRate (10%) > interestRate (6%) — without the clamp, the raw rate
    // spread goes negative and prices the renewal "cost" as a bonus, an
    // economically meaningless negative `lostInterest`.
    const account = makeAccount({
      autoRenew: true,
      interestRate: 6,
      earlyWithdrawalRule: { kind: "lose-all-interest", demandRate: 10 },
    });
    const result = earlyWithdrawalResult(account, "2026-05-01"); // 30 days into renewal
    expect(result.afterMaturity).toBe(true);
    expect(Number(result.lostInterest)).toBe(0);
    expect(Number(result.totalCost)).toBe(0);
    expect(Number(result.lostInterest)).toBeGreaterThanOrEqual(0);
  });
});
