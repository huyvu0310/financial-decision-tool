import { describe, it, expect } from "vitest";
import { toDec, fromDec, generateSchedule } from "@/lib/loan-engine";
import type { PenaltyConfig, EarlyRepayment } from "@/lib/loan-engine";
import { Decimal } from "@/lib/loan-engine/decimal-config";
import { planHousePurchase } from "./house-purchase-engine";
import { maturityValue } from "./term-deposit-engine";
import type { SavingsAccount, HousePlanInputs } from "./types";

const NO_PENALTY: PenaltyConfig = { type: "percent-of-extra", rules: [{ fromYear: 1, value: 0 }] };

function makeInputs(overrides: Partial<HousePlanInputs> = {}): HousePlanInputs {
  return {
    purchasePrice: "1300000000",
    downPayment: "300000000",
    purchaseDate: "2026-03-01",
    mortgage: { termYears: 20, interestRate: 8.5, repaymentMethod: "equal-principal" },
    currentCash: "0",
    monthlyIncome: "0",
    monthlyExpenses: "0",
    emergencyFundMonths: 6,
    horizonMonths: 12,
    ...overrides,
  };
}

function makeAccount(id: string, overrides: Partial<SavingsAccount> = {}): SavingsAccount {
  return {
    id,
    principal: "500000000",
    interestRate: 6,
    depositDate: "2025-01-01",
    maturityDate: "2027-01-01",
    interestPayout: "at-maturity",
    autoRenew: false,
    earlyWithdrawalRule: { kind: "lose-all-interest" },
    ...overrides,
  };
}

describe("planHousePurchase — PRD §28 example", () => {
  it("funds part of the down payment from savings; mortgage = price − funded; ≥1 action per event", () => {
    const inputs = makeInputs({
      purchasePrice: "1500000000",
      downPayment: "500000000",
      purchaseDate: "2026-04-01", // month 4 relative to today = 2026-01-01
      currentCash: "50000000",
      monthlyIncome: "30000000",
      monthlyExpenses: "20000000",
      horizonMonths: 24,
    });
    const account = makeAccount("acc1", {
      principal: "600000000",
      depositDate: "2025-06-01",
      maturityDate: "2027-06-01", // within the 24-month horizon
    });

    const plan = planHousePurchase(inputs, [account], NO_PENALTY, "2026-01-01");

    // F8 pre-pass: projectedCashAtPurchase = 50M + 3×10M surplus = 80M.
    // amountFromSavings = 500M − 80M = 420M ⇒ withdrawn exactly (lose-all-interest).
    expect(plan.withdrawalPlan.status).toBe("OK");
    expect(plan.withdrawalPlan.totalWithdrawn).toBe("420000000");

    // loanAmountNeeded = purchasePrice − downPayment (fully funded by cash+withdrawal).
    expect(plan.loanTimeline.rows[0].beginningPrincipal).toBe("1000000000");

    // Purchase month (row 4): F2a inflow prevents a phantom deficit.
    const purchaseRow = plan.cashFlow[3];
    expect(purchaseRow.month).toBe(4);
    expect(purchaseRow.withdrawalProceeds).toBe("420000000");
    expect(purchaseRow.downPayment).toBe("500000000");
    expect(purchaseRow.closing).toBe("10000000");

    // ≥1 recommended action per event (1 withdrawal line + 1 deposit maturity).
    expect(plan.actions.length).toBeGreaterThanOrEqual(2);
    expect(plan.actions.some((a) => a.action.includes("acc1") && a.date === "2026-04-01")).toBe(true);
    expect(plan.actions.some((a) => a.date === "2027-06-01")).toBe(true);
    // Actions sorted by date.
    const dates = plan.actions.map((a) => a.date);
    expect([...dates].sort()).toEqual(dates);
  });
});

describe("planHousePurchase — conservation of cash (F2)", () => {
  it("credits withdrawal proceeds in the purchase month and never phantom-credits a withdrawn deposit's full maturity value", () => {
    const inputs = makeInputs({
      purchasePrice: "800000000",
      downPayment: "300000000",
      purchaseDate: "2026-02-01", // purchase month index 2
      horizonMonths: 8,
    });
    const account = makeAccount("acc-partial", {
      principal: "500000000",
      depositDate: "2025-01-01",
      maturityDate: "2026-06-01", // matures at month index 6, unmatured at purchase
      interestPayout: "at-maturity",
    });

    const plan = planHousePurchase(inputs, [account], NO_PENALTY, "2026-01-01");

    // amountFromSavings = 300M (no cash/salary), withdrawn in full at 300M
    // (lose-all-interest ⇒ cash === principal withdrawn).
    expect(plan.withdrawalPlan.totalWithdrawn).toBe("300000000");
    const remainingAfter = plan.withdrawalPlan.lines[0].remainingAfter;
    expect(remainingAfter).toBe("200000000");

    // F2c: down-payment outflow and withdrawal inflow land in the SAME month.
    const purchaseRow = plan.cashFlow[1];
    expect(purchaseRow.month).toBe(2);
    expect(purchaseRow.withdrawalProceeds).toBe("300000000");
    expect(purchaseRow.downPayment).toBe("300000000");
    expect(purchaseRow.closing).toBe("0"); // no phantom deficit (would be -300M without F2a)

    // F2b: the maturity credit uses the REMAINING principal (200M), never the
    // original 500M — i.e. strictly less than the account's full maturity value.
    const maturityRow = plan.cashFlow.find((r) => r.month === 6)!;
    const remainingAccount: SavingsAccount = { ...account, principal: remainingAfter };
    const expectedCredit = fromDec(maturityValue(remainingAccount));
    expect(maturityRow.depositMaturities).toBe(expectedCredit);
    expect(toDec(maturityRow.depositMaturities).lessThan(maturityValue(account))).toBe(true);

    // Conservation identity holds for every single row (no phantom money anywhere).
    let expectedOpening = toDec(inputs.currentCash);
    for (const row of plan.cashFlow) {
      expect(row.opening).toBe(fromDec(expectedOpening));
      const inflows = toDec(row.salary)
        .plus(toDec(row.bonus))
        .plus(toDec(row.withdrawalProceeds))
        .plus(toDec(row.depositMaturities))
        .plus(toDec(row.depositInterest));
      const outflows = toDec(row.downPayment).plus(toDec(row.loanPayment)).plus(toDec(row.livingExpenses));
      const expectedClosing = toDec(row.opening).plus(inflows).minus(outflows);
      expect(row.closing).toBe(fromDec(expectedClosing));
      expectedOpening = expectedClosing;
    }
  });
});

describe("planHousePurchase — cash-rich household (F8)", () => {
  it("breaks zero deposits when currentCash already covers the down payment", () => {
    const inputs = makeInputs({
      purchasePrice: "1300000000",
      downPayment: "300000000",
      currentCash: "1000000000",
      purchaseDate: "2026-01-15", // purchase this same month
      horizonMonths: 6,
    });
    const account = makeAccount("acc-untouched");

    const plan = planHousePurchase(inputs, [account], NO_PENALTY, "2026-01-01");

    expect(plan.withdrawalPlan.lines).toHaveLength(0);
    expect(plan.withdrawalPlan.totalWithdrawn).toBe("0");
    expect(plan.loanTimeline.rows[0].beginningPrincipal).toBe("1000000000"); // 1.3B − 0.3B
  });
});

describe("planHousePurchase — mortgage LoanConfig mapping (F15c)", () => {
  it("reuses the passed-in penalty config, fixed rate, reduce-term, and wires a beneficial post-purchase bonus", () => {
    const penalty: PenaltyConfig = {
      type: "percent-of-extra",
      rules: [
        { fromYear: 1, toYear: 1, value: 2 },
        { fromYear: 2, value: 0 },
      ],
    };
    const inputs = makeInputs({
      purchasePrice: "1300000000",
      downPayment: "300000000",
      currentCash: "1000000000", // cash-rich ⇒ loanAmount = purchasePrice − downPayment exactly
      purchaseDate: "2026-03-01",
      mortgage: { termYears: 20, interestRate: 9, repaymentMethod: "emi" },
      monthlyIncome: "50000000",
      monthlyExpenses: "20000000",
      expectedBonus: { amount: "100000000", date: "2026-05-01" }, // 2 months into the loan (year 1 ⇒ penalty band)
      horizonMonths: 12,
    });

    const plan = planHousePurchase(inputs, [], penalty, "2026-01-01");

    expect(plan.loanTimeline.rows[0].beginningPrincipal).toBe("1000000000");
    expect(plan.loanTimeline.rows[0].interestRate).toBe(9); // fixed rate mapping

    const wiredExtra: EarlyRepayment = { id: "bonus-prepayment", date: "2026-05-01", amount: "100000000" };
    const expectedSchedule = generateSchedule(
      {
        amount: "1000000000",
        startDate: "2026-03-01",
        termYears: 20,
        repaymentMethod: "emi",
        currency: "VND",
        interest: { type: "fixed", fixedRate: 9 },
        penalty,
        recalcMode: "reduce-term",
      },
      [wiredExtra],
    );
    expect(plan.loanTimeline).toEqual(expectedSchedule);
    // Bonus lands inside the year-1 penalty band ⇒ the configured penalty (not
    // a zero-penalty default) must show up on that row.
    const bonusRow = plan.loanTimeline.rows.find((r) => r.paymentDate === "2026-05-01")!;
    expect(new Decimal(bonusRow.penalty).greaterThan(0)).toBe(true);
    expect(plan.actions.some((a) => a.date === "2026-05-01" && a.action.includes("thưởng"))).toBe(true);
  });

  it("never wires a PRE-purchase bonus into the loan (already funds the down payment via F8)", () => {
    const inputs = makeInputs({
      purchasePrice: "1300000000",
      downPayment: "300000000",
      currentCash: "0",
      monthlyIncome: "0",
      monthlyExpenses: "0",
      purchaseDate: "2026-06-01",
      expectedBonus: { amount: "300000000", date: "2026-02-01" }, // before purchaseDate
      horizonMonths: 8,
    });

    const plan = planHousePurchase(inputs, [], NO_PENALTY, "2026-01-01");

    // Bonus fully funds the down payment pre-purchase ⇒ no savings withdrawal needed.
    expect(plan.withdrawalPlan.totalWithdrawn).toBe("0");
    expect(plan.actions.some((a) => a.action.includes("thưởng"))).toBe(false);
  });
});

describe("planHousePurchase — auto-renew maturities never count as cash (M-3)", () => {
  it("does not offset a deficit month with an auto-renew account's maturity value", () => {
    const inputs = makeInputs({
      purchasePrice: "0",
      downPayment: "0",
      purchaseDate: "2030-01-01", // purchase beyond the horizon — irrelevant here
      currentCash: "0",
      monthlyIncome: "0",
      monthlyExpenses: "10000000",
      horizonMonths: 3,
    });
    const account = makeAccount("acc-renew", {
      principal: "50000000",
      depositDate: "2025-01-01",
      maturityDate: "2026-02-01", // matures at horizon month 2
      autoRenew: true,
      interestPayout: "at-maturity",
    });

    const plan = planHousePurchase(inputs, [account], NO_PENALTY, "2026-01-01");

    const maturityRow = plan.cashFlow.find((r) => r.month === 2)!;
    // Rolled over automatically — must NOT appear as a cash inflow.
    expect(maturityRow.depositMaturities).toBe("0");
    // No phantom cash relief: the deficit this month is real (expenses only,
    // no inflows) and must still be flagged.
    expect(maturityRow.isDeficit).toBe(true);
    expect(plan.feasible).toBe(false);

    // The rolled-over value is still counted — as a HELD deposit — in net
    // worth (never lost, never double-counted as cash).
    const rolled = maturityValue(account);
    expect(maturityRow.netWorth).toBe(fromDec(toDec(maturityRow.closing).plus(rolled)));

    // The held value persists into later months too (flat, no further
    // growth modeled past the rollover).
    const nextRow = plan.cashFlow.find((r) => r.month === 3)!;
    expect(nextRow.depositMaturities).toBe("0");
    expect(nextRow.netWorth).toBe(fromDec(toDec(nextRow.closing).plus(rolled)));
  });

  it("credits a NON-auto-renew account's maturity as cash as before (regression guard)", () => {
    const inputs = makeInputs({
      purchasePrice: "0",
      downPayment: "0",
      purchaseDate: "2030-01-01",
      currentCash: "0",
      monthlyIncome: "0",
      monthlyExpenses: "10000000",
      horizonMonths: 3,
    });
    const account = makeAccount("acc-plain", {
      principal: "50000000",
      depositDate: "2025-01-01",
      maturityDate: "2026-02-01",
      autoRenew: false,
      interestPayout: "at-maturity",
    });

    const plan = planHousePurchase(inputs, [account], NO_PENALTY, "2026-01-01");
    const maturityRow = plan.cashFlow.find((r) => r.month === 2)!;
    expect(maturityRow.depositMaturities).toBe(fromDec(maturityValue(account)));
  });
});

describe("planHousePurchase — deficit detection", () => {
  it("flags every month as a deficit when living expenses exceed all inflows", () => {
    const inputs = makeInputs({
      purchasePrice: "0",
      downPayment: "0",
      purchaseDate: "2030-01-01", // far beyond the horizon — purchase never happens in-window
      currentCash: "0",
      monthlyIncome: "5000000",
      monthlyExpenses: "20000000",
      horizonMonths: 3,
    });

    const plan = planHousePurchase(inputs, [], NO_PENALTY, "2026-01-01");

    expect(plan.deficitMonths).toEqual([1, 2, 3]);
    expect(plan.feasible).toBe(false);
    expect(plan.cashFlow.every((r) => r.isDeficit)).toBe(true);
    expect(plan.cashFlow[0].closing).toBe("-15000000");
  });
});
