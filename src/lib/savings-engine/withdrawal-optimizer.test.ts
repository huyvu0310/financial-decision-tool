import { describe, it, expect } from "vitest";
import { toDec } from "@/lib/loan-engine";
import { optimizeWithdrawals, compareWithdrawalStrategies } from "./withdrawal-optimizer";
import type { SavingsAccount } from "./types";

/**
 * Deterministic adversarial fixtures only (F6) — no randomized/property tests.
 */
function makeAccount(id: string, overrides: Partial<SavingsAccount> = {}): SavingsAccount {
  return {
    id,
    principal: "500000000",
    interestRate: 6,
    depositDate: "2026-01-01",
    maturityDate: "2026-07-01",
    interestPayout: "at-maturity",
    autoRenew: false,
    earlyWithdrawalRule: { kind: "lose-all-interest" },
    ...overrides,
  };
}

describe("optimizeWithdrawals — §25 corrected fixture (F1)", () => {
  it("matured accounts are zero-cost; only the unmatured account pays, and cash conservation holds", () => {
    const accountA = makeAccount("A", { principal: "500000000", maturityDate: "2026-07-20" });
    const accountB = makeAccount("B", {
      principal: "400000000",
      depositDate: "2026-02-10",
      maturityDate: "2026-08-10",
    });
    const accountC = makeAccount("C", {
      principal: "700000000",
      interestRate: 7,
      maturityDate: "2027-01-01",
      earlyWithdrawalRule: { kind: "demand-interest", demandRate: 0.2 },
    });
    const requiredDate = "2026-08-15";
    const requiredAmount = "1200000000";

    const plan = optimizeWithdrawals([accountA, accountB, accountC], requiredAmount, requiredDate);

    expect(plan.status).toBe("OK");
    expect(plan.excluded).toHaveLength(0);

    const lineA = plan.lines.find((l) => l.accountId === "A")!;
    const lineB = plan.lines.find((l) => l.accountId === "B")!;
    const lineC = plan.lines.find((l) => l.accountId === "C")!;
    expect(lineA.afterMaturity).toBe(true);
    expect(lineB.afterMaturity).toBe(true);
    expect(lineA.lostInterest).toBe("0");
    expect(lineB.lostInterest).toBe("0");
    expect(Number(lineC.lostInterest)).toBeGreaterThan(0);
    // Only C carries any economic cost.
    const costlyLines = plan.lines.filter((l) => Number(l.lostInterest) + Number(l.penalty) > 0);
    expect(costlyLines.map((l) => l.accountId)).toEqual(["C"]);

    // A+B alone can't cover 1.2B, so C is drained partially, not fully.
    expect(Number(lineC.principalUsed)).toBeGreaterThan(0);
    expect(Number(lineC.principalUsed)).toBeLessThan(700000000);

    const sumWithdrawn = plan.lines.reduce((sum, l) => sum.plus(toDec(l.withdrawAmount)), toDec("0"));
    expect(sumWithdrawn.greaterThanOrEqualTo(toDec(requiredAmount))).toBe(true);
  });
});

describe("optimizeWithdrawals — realizability (conservation, F1)", () => {
  const rules: Array<[string, SavingsAccount["earlyWithdrawalRule"]]> = [
    ["lose-all-interest", { kind: "lose-all-interest" }],
    ["demand-interest", { kind: "demand-interest", demandRate: 0.2 }],
    ["fixed-penalty", { kind: "fixed-penalty", fixedPenaltyPercent: 1 }],
  ];

  it.each(rules)("%s: sum(withdrawnCash) >= requiredAmount when OK", (_label, rule) => {
    const account = makeAccount("acc", { principal: "500000000", earlyWithdrawalRule: rule });
    const requiredDate = "2026-03-01"; // before the 2026-07-01 maturity
    const requiredAmount = "300000000";

    const plan = optimizeWithdrawals([account], requiredAmount, requiredDate);

    expect(plan.status).toBe("OK");
    const sum = plan.lines.reduce((s, l) => s.plus(toDec(l.withdrawAmount)), toDec("0"));
    expect(sum.greaterThanOrEqualTo(toDec(requiredAmount))).toBe(true);
  });
});

describe("optimizeWithdrawals — exclusions (F1, F5)", () => {
  it("excludes zero-principal and not-yet-deposited accounts without NaN, deterministic order", () => {
    const zeroPrincipal = makeAccount("zero", { principal: "0" });
    const notYetDeposited = makeAccount("future", {
      depositDate: "2026-09-01",
      maturityDate: "2027-01-01",
    });
    const normal = makeAccount("normal", { principal: "500000000" });
    const requiredDate = "2026-03-01";

    const plan = optimizeWithdrawals([zeroPrincipal, notYetDeposited, normal], "100000000", requiredDate);

    expect(plan.excluded).toEqual([
      { accountId: "zero", reason: "no-cash" },
      { accountId: "future", reason: "not-yet-deposited" },
    ]);
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0].accountId).toBe("normal");
    for (const line of plan.lines) {
      expect(Number.isNaN(Number(line.withdrawAmount))).toBe(false);
      expect(Number.isNaN(Number(line.principalUsed))).toBe(false);
    }
  });
});

describe("optimizeWithdrawals — insufficient funds", () => {
  it("need > total realizable ⇒ INSUFFICIENT_FUNDS with an exact conserved shortfall", () => {
    const account = makeAccount("acc", { principal: "500000000" });
    const requiredDate = "2026-03-01";
    const requiredAmount = "10000000000"; // far beyond what's available

    const plan = optimizeWithdrawals([account], requiredAmount, requiredDate);

    expect(plan.status).toBe("INSUFFICIENT_FUNDS");
    expect(Number(plan.shortfall)).toBeGreaterThan(0);
    const total = toDec(plan.totalWithdrawn).plus(toDec(plan.shortfall));
    expect(total.toFixed()).toBe(requiredAmount);
  });
});

describe("optimizeWithdrawals — equal-cost tie breaks to nearest maturity", () => {
  it("both matured (cost 0); the earlier-maturity account is drained first", () => {
    const early = makeAccount("early", { principal: "300000000", maturityDate: "2026-05-01" });
    const late = makeAccount("late", { principal: "300000000", maturityDate: "2026-06-01" });
    const requiredDate = "2026-07-01"; // both matured

    const plan = optimizeWithdrawals([early, late], "100000000", requiredDate);

    expect(plan.status).toBe("OK");
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0].accountId).toBe("early");
  });
});

describe("optimizeWithdrawals — custom rule is all-or-nothing (F6)", () => {
  it("a cheaper custom-rule account is withdrawn in FULL, even though the need is smaller", () => {
    const custom = makeAccount("custom", {
      principal: "200000000",
      earlyWithdrawalRule: { kind: "custom", customLostInterest: "5000000" },
    });
    const fixedPenalty = makeAccount("fp", {
      principal: "500000000",
      earlyWithdrawalRule: { kind: "fixed-penalty", fixedPenaltyPercent: 5 },
    });
    const requiredDate = "2026-03-01";

    const plan = optimizeWithdrawals([custom, fixedPenalty], "100000000", requiredDate);

    expect(plan.status).toBe("OK");
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0].accountId).toBe("custom");
    expect(plan.lines[0].principalUsed).toBe("200000000"); // full principal, not just the 100M need
  });
});

describe("compareWithdrawalStrategies — Strategy C != Strategy D (F12)", () => {
  it("penalty-based sort (C) drains the costlier zero-penalty account first, unlike optimal (D)", () => {
    const zeroPenaltyButCostly = makeAccount("Z", {
      principal: "500000000",
      interestRate: 10,
      maturityDate: "2027-01-01",
      earlyWithdrawalRule: { kind: "lose-all-interest" },
    });
    const smallPenaltyButCheap = makeAccount("W", {
      principal: "500000000",
      interestRate: 6,
      maturityDate: "2027-01-01",
      earlyWithdrawalRule: { kind: "fixed-penalty", fixedPenaltyPercent: 0.5 },
    });
    const requiredDate = "2026-07-01"; // well before maturity for both
    const requiredAmount = "300000000";

    const comparison = compareWithdrawalStrategies(
      [zeroPenaltyButCostly, smallPenaltyButCheap],
      requiredAmount,
      requiredDate,
    );

    const strategyC = comparison.strategies.find((s) => s.id === "highest-penalty-last")!;
    const strategyD = comparison.strategies.find((s) => s.id === "optimal")!;

    expect(strategyC.plan.lines[0]?.accountId).toBe("Z"); // zero penalty field ⇒ withdrawn first under C
    expect(strategyD.plan.lines[0]?.accountId).toBe("W"); // lowest cost-per-unit ⇒ withdrawn first under D
    expect(Number(strategyC.plan.totalCost)).toBeGreaterThan(Number(strategyD.plan.totalCost));
    expect(comparison.recommendedId).toBe("optimal");
  });
});
