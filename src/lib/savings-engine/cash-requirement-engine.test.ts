import { describe, it, expect } from "vitest";
import { planCashRequirements } from "./cash-requirement-engine";
import type { SavingsAccount, CashRequirement } from "./types";

function makeAccount(id: string, overrides: Partial<SavingsAccount> = {}): SavingsAccount {
  return {
    id,
    principal: "500000000",
    interestRate: 6,
    depositDate: "2026-01-01",
    maturityDate: "2027-01-01",
    interestPayout: "at-maturity",
    autoRenew: false,
    earlyWithdrawalRule: { kind: "lose-all-interest" },
    ...overrides,
  };
}

describe("planCashRequirements — sequential matcher (§24)", () => {
  it("processes requirements in requiredByDate order regardless of input order", () => {
    const account = makeAccount("acc", { principal: "1000000000" });
    const requirements: CashRequirement[] = [
      { id: "req-2", amount: "400000000", requiredByDate: "2026-08-01" },
      { id: "req-1", amount: "300000000", requiredByDate: "2026-05-01" }, // earlier, listed 2nd
    ];

    const result = planCashRequirements([account], requirements);

    expect(result.plans.map((p) => p.requirementId)).toEqual(["req-1", "req-2"]);
  });

  it("never double-spends one deposit: each requirement decrements the shared pool", () => {
    const account = makeAccount("acc", { principal: "1000000000" });
    const requirements: CashRequirement[] = [
      { id: "req-1", amount: "300000000", requiredByDate: "2026-05-01" },
      { id: "req-2", amount: "400000000", requiredByDate: "2026-08-01" },
    ];

    const result = planCashRequirements([account], requirements);
    const [plan1, plan2] = result.plans.map((p) => p.plan);

    expect(plan1.status).toBe("OK");
    expect(plan2.status).toBe("OK");
    expect(result.unmetRequirementIds).toHaveLength(0);

    // req-1 consumes 300M of the 1B principal; req-2 must see only the remainder.
    expect(plan1.lines[0].principalUsed).toBe("300000000");
    expect(plan1.lines[0].remainingAfter).toBe("700000000");
    // req-2 draws from the already-decremented 700M pool, leaving 300M.
    expect(plan2.lines[0].principalUsed).toBe("400000000");
    expect(plan2.lines[0].remainingAfter).toBe("300000000");
  });

  it("marks a later requirement INSUFFICIENT_FUNDS once the pool is exhausted", () => {
    const account = makeAccount("acc", { principal: "500000000" });
    const requirements: CashRequirement[] = [
      { id: "req-1", amount: "500000000", requiredByDate: "2026-05-01" },
      { id: "req-2", amount: "100000000", requiredByDate: "2026-06-01" },
    ];

    const result = planCashRequirements([account], requirements);

    expect(result.plans[0].plan.status).toBe("OK");
    expect(result.plans[1].plan.status).toBe("INSUFFICIENT_FUNDS");
    expect(result.plans[1].plan.shortfall).toBe("100000000");
    expect(result.unmetRequirementIds).toEqual(["req-2"]);
  });
});
