import type { EarlyWithdrawalRuleKind, InterestPayout } from "@/lib/savings-engine";

/** Vietnamese display labels shared across the savings account form/manager/optimizer. */
export const PAYOUT_LABELS: Record<InterestPayout, string> = {
  "at-maturity": "Cuối kỳ",
  monthly: "Hàng tháng",
  quarterly: "Hàng quý",
};

export const RULE_KIND_LABELS: Record<EarlyWithdrawalRuleKind, string> = {
  "lose-all-interest": "Mất toàn bộ lãi",
  "demand-interest": "Lãi suất không kỳ hạn",
  "fixed-penalty": "Phí phạt cố định",
  custom: "Tùy chỉnh",
};
