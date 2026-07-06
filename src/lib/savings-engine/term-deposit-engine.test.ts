import { describe, it, expect } from "vitest";
import {
  daysBetween,
  simpleInterest,
  fullTermDays,
  accruedInterest,
  maturityValue,
  maturityValueString,
} from "./term-deposit-engine";
import { Decimal } from "@/lib/loan-engine/decimal-config";
import type { SavingsAccount } from "./types";

function makeAccount(overrides: Partial<SavingsAccount> = {}): SavingsAccount {
  return {
    id: "acc-1",
    principal: "500000000",
    interestRate: 6,
    depositDate: "2026-01-01",
    maturityDate: "2026-04-01", // 90 days (Jan 31 + Feb 28 + Mar 31)
    interestPayout: "at-maturity",
    autoRenew: false,
    earlyWithdrawalRule: { kind: "demand-interest", demandRate: 0.2 },
    ...overrides,
  };
}

describe("daysBetween", () => {
  it("computes calendar days end - start, TZ-safe", () => {
    expect(daysBetween("2026-01-01", "2026-04-01")).toBe(90);
    expect(daysBetween("2026-01-01", "2027-01-01")).toBe(365); // 2026 not leap
  });

  it("clamps negative day-counts to 0 (F5 — no throw on before-deposit)", () => {
    expect(daysBetween("2026-06-01", "2026-01-01")).toBe(0);
  });
});

describe("simpleInterest", () => {
  it("computes P × rate% × days/365 — hand-computed fixture", () => {
    // 500M @ 6% for 90 days ≈ 7,397,260.27
    const result = simpleInterest(new Decimal("500000000"), 6, 90);
    expect(result.toDecimalPlaces(2).toFixed()).toBe("7397260.27");
  });

  it("clamps negative days to 0", () => {
    expect(simpleInterest(new Decimal("100"), 6, -10).toFixed()).toBe("0");
  });
});

describe("accruedInterest", () => {
  it("matches hand-computed fixture at 90 days", () => {
    const account = makeAccount();
    const result = accruedInterest(account, "2026-04-01");
    expect(result.toDecimalPlaces(2).toFixed()).toBe("7397260.27");
  });

  it("is deposit-day EXCLUSIVE (zero interest on the deposit date itself)", () => {
    const account = makeAccount();
    expect(accruedInterest(account, "2026-01-01").toFixed()).toBe("0");
  });

  it("caps at the full-term amount once past maturity (no over-accrual)", () => {
    const account = makeAccount();
    const atMaturity = accruedInterest(account, "2026-04-01");
    const wellPastMaturity = accruedInterest(account, "2027-01-01");
    expect(wellPastMaturity.toFixed()).toBe(atMaturity.toFixed());
  });
});

describe("fullTermDays / maturityValue", () => {
  it("computes a clean 365-day term maturity value", () => {
    const account = makeAccount({
      principal: "100000000",
      interestRate: 6,
      depositDate: "2026-01-01",
      maturityDate: "2027-01-01",
    });
    expect(fullTermDays(account)).toBe(365);
    expect(maturityValueString(account)).toBe("106000000");
  });

  it("maturityValue = principal + full-term simple interest", () => {
    const account = makeAccount();
    const expected = new Decimal("500000000").plus(
      simpleInterest(new Decimal("500000000"), 6, 90),
    );
    expect(maturityValue(account).toFixed()).toBe(expected.toFixed());
  });
});
