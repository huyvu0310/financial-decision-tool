import { toDec } from "@/lib/loan-engine";
import { optimizeWithdrawals } from "./withdrawal-optimizer";
import type { SavingsAccount, CashRequirement, CashRequirementsPlan, WithdrawalPlan } from "./types";

/**
 * Sequential multi-requirement cash matcher (PRD §24, P3).
 *
 * Requirements are serviced in `requiredByDate` order; each account's
 * post-withdrawal balance carries forward into the next requirement's pool
 * so no deposit is ever double-spent. Fully-drained accounts are dropped
 * (F1 — avoids reintroducing a zero-principal account into a later pass).
 */

/** Applies a plan's lines to `pool`, replacing/dropping consumed accounts. */
function applyPlan(pool: SavingsAccount[], plan: WithdrawalPlan): SavingsAccount[] {
  const remainingById = new Map(plan.lines.map((line) => [line.accountId, line.remainingAfter]));
  const next: SavingsAccount[] = [];

  for (const account of pool) {
    const remainingPrincipal = remainingById.get(account.id);
    if (remainingPrincipal === undefined) {
      next.push(account); // untouched (excluded or never selected)
      continue;
    }
    if (toDec(remainingPrincipal).lessThanOrEqualTo(0)) continue; // fully drained
    next.push({ ...account, principal: remainingPrincipal });
  }
  return next;
}

/**
 * Plans withdrawals for every requirement in date order, decrementing the
 * shared account pool between requirements. Returns each per-requirement
 * plan plus the IDs of any requirement left `INSUFFICIENT_FUNDS`.
 */
export function planCashRequirements(
  accounts: SavingsAccount[],
  requirements: CashRequirement[],
): CashRequirementsPlan {
  const orderedRequirements = [...requirements].sort((a, b) =>
    a.requiredByDate < b.requiredByDate ? -1 : a.requiredByDate > b.requiredByDate ? 1 : 0,
  );

  let pool = accounts.map((account) => ({ ...account }));
  const plans: CashRequirementsPlan["plans"] = [];
  const unmetRequirementIds: string[] = [];

  for (const requirement of orderedRequirements) {
    const plan = optimizeWithdrawals(pool, requirement.amount, requirement.requiredByDate);
    plans.push({ requirementId: requirement.id, plan });
    if (plan.status !== "OK") unmetRequirementIds.push(requirement.id);
    pool = applyPlan(pool, plan);
  }

  return { plans, unmetRequirementIds };
}
