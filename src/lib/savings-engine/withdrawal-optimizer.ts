import { toDec, fromDec, clampZero } from "@/lib/loan-engine";
import { Decimal } from "@/lib/loan-engine/decimal-config";
import { earlyWithdrawalResult } from "./early-withdrawal-engine";
import {
  buildDescriptors,
  buildLine,
  optimalComparator,
  earliestMaturityComparator,
  lowestRateComparator,
  highestPenaltyLastComparator,
  type AccountDescriptor,
  type Exclusion,
} from "./withdrawal-descriptor";
import type { SavingsAccount, WithdrawalPlan, StrategyComparison, StrategyResult } from "./types";

/**
 * Greedy withdrawal optimizer + 4-way strategy comparison (PRD §25–26, P3).
 *
 * Greedy sub-optimality is only proven for LINEAR rules (lose-all-interest,
 * demand-interest, fixed-penalty — cash scales proportionally with the
 * principal withdrawn). `custom`-rule accounts are non-linear (an absolute
 * lost-interest amount) so they are treated ALL-OR-NOTHING (F6) — never
 * partially withdrawn — which preserves greedy correctness for the rest.
 */

/** Sorts `descriptors` by `comparator` and greedily fills `need` (net cash). */
function runStrategy(
  descriptors: AccountDescriptor[],
  need: Decimal,
  requiredDateISO: string,
  comparator: (a: AccountDescriptor, b: AccountDescriptor) => number,
): Omit<WithdrawalPlan, "excluded"> {
  const sorted = [...descriptors].sort(comparator);
  const lines: WithdrawalPlan["lines"] = [];
  let remainingNeed = need;

  for (const descriptor of sorted) {
    if (remainingNeed.lessThanOrEqualTo(0)) break;

    if (descriptor.isCustom) {
      // F6: indivisible — take the FULL principal; overshoot is acceptable.
      const full = earlyWithdrawalResult(
        descriptor.account,
        requiredDateISO,
        descriptor.account.principal,
      );
      lines.push(buildLine(descriptor.account, full, descriptor.principal));
      remainingNeed = remainingNeed.minus(toDec(full.withdrawnCash));
      continue;
    }

    // Divisible rules are linear in the withdrawn principal, so the exact
    // principal `Pw` needed to realize `remainingNeed` cash solves
    // `remainingNeed = Pw × (withdrawable / principal)`. Round UP to the
    // next whole unit so 28-sig-fig Decimal division can never leave the
    // recomputed cash a hair short of `remainingNeed` (conservation).
    let principalWithdrawn = remainingNeed
      .times(descriptor.principal)
      .dividedBy(descriptor.withdrawable)
      .toDecimalPlaces(0, Decimal.ROUND_UP);
    if (principalWithdrawn.greaterThan(descriptor.principal)) {
      principalWithdrawn = descriptor.principal;
    }

    const line = earlyWithdrawalResult(
      descriptor.account,
      requiredDateISO,
      fromDec(principalWithdrawn),
    );
    lines.push(buildLine(descriptor.account, line, principalWithdrawn));
    remainingNeed = remainingNeed.minus(toDec(line.withdrawnCash));
  }

  const isOk = remainingNeed.lessThanOrEqualTo(0);
  const totals = lines.reduce(
    (acc, line) => ({
      totalWithdrawn: acc.totalWithdrawn.plus(toDec(line.withdrawAmount)),
      totalLostInterest: acc.totalLostInterest.plus(toDec(line.lostInterest)),
      totalPenalty: acc.totalPenalty.plus(toDec(line.penalty)),
    }),
    { totalWithdrawn: new Decimal(0), totalLostInterest: new Decimal(0), totalPenalty: new Decimal(0) },
  );

  return {
    status: isOk ? "OK" : "INSUFFICIENT_FUNDS",
    lines,
    totalWithdrawn: fromDec(totals.totalWithdrawn),
    totalLostInterest: fromDec(totals.totalLostInterest),
    totalPenalty: fromDec(totals.totalPenalty),
    totalCost: fromDec(totals.totalLostInterest.plus(totals.totalPenalty)),
    shortfall: isOk ? "0" : fromDec(remainingNeed),
  };
}

/** Greedy-optimal withdrawal plan minimizing total economic cost (PRD §25). */
export function optimizeWithdrawals(
  accounts: SavingsAccount[],
  requiredAmount: string,
  requiredDateISO: string,
): WithdrawalPlan {
  const { descriptors, excluded } = buildDescriptors(accounts, requiredDateISO);
  const need = clampZero(toDec(requiredAmount));
  return { ...runStrategy(descriptors, need, requiredDateISO, optimalComparator), excluded };
}

const STRATEGY_DEFS: {
  id: StrategyResult["id"];
  label: string;
  comparator: (a: AccountDescriptor, b: AccountDescriptor) => number;
}[] = [
  { id: "earliest-maturity", label: "Rút sổ đáo hạn sớm nhất trước", comparator: earliestMaturityComparator },
  { id: "lowest-rate", label: "Rút sổ lãi suất thấp nhất trước", comparator: lowestRateComparator },
  {
    id: "highest-penalty-last",
    label: "Rút sổ phạt cao nhất sau cùng",
    comparator: highestPenaltyLastComparator,
  },
  { id: "optimal", label: "Tối ưu chi phí (khuyến nghị)", comparator: optimalComparator },
];

/** Picks the recommended strategy: min totalCost among OK plans (tie → optimal);
 * if none are OK, smallest shortfall then smallest totalCost (tie → optimal). */
function pickRecommended(strategies: StrategyResult[]): StrategyResult["id"] {
  const okStrategies = strategies.filter((s) => s.plan.status === "OK");
  const pool = okStrategies.length > 0 ? okStrategies : strategies;
  const rankOf = (s: StrategyResult): Decimal[] =>
    okStrategies.length > 0
      ? [toDec(s.plan.totalCost)]
      : [toDec(s.plan.shortfall), toDec(s.plan.totalCost)];

  let best = pool[0];
  for (const candidate of pool.slice(1)) {
    const candidateRank = rankOf(candidate);
    const bestRank = rankOf(best);
    let cmp = 0;
    for (let i = 0; i < candidateRank.length && cmp === 0; i += 1) {
      cmp = candidateRank[i].cmp(bestRank[i]);
    }
    if (cmp < 0 || (cmp === 0 && candidate.id === "optimal")) best = candidate;
  }
  return best.id;
}

/** 4-way strategy comparison (PRD §26): earliest-maturity, lowest-rate,
 * highest-penalty-last (F12), and optimal. */
export function compareWithdrawalStrategies(
  accounts: SavingsAccount[],
  requiredAmount: string,
  requiredDateISO: string,
): StrategyComparison {
  const { descriptors, excluded } = buildDescriptors(accounts, requiredDateISO);
  const need = clampZero(toDec(requiredAmount));

  const strategies: StrategyResult[] = STRATEGY_DEFS.map((def) => ({
    id: def.id,
    label: def.label,
    plan: { ...runStrategy(descriptors, need, requiredDateISO, def.comparator), excluded },
  }));

  return { strategies, recommendedId: pickRecommended(strategies) };
}
