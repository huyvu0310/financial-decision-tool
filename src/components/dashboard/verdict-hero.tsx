"use client";
import React from "react";
import { useDerivedLoan } from "@/store/use-derived";
import { useLoanStore } from "@/store/use-loan-store";
import { formatCurrency, toDec } from "@/lib/loan-engine";
import { CheckCircle2, XCircle, Sparkles } from "lucide-react";

/**
 * The headline answer, split out of `summary-cards.tsx` to keep that file
 * under the project's file-size guideline. Rendered as the signature
 * INVERTED section: deep slate background, dot texture, accent glow,
 * gradient icon. This is the spotlight.
 */

/** A metric "well" on the inverted (dark) hero. */
function HeroMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/50">{label}</p>
      <p className="mt-1.5 text-xl font-semibold tabular-nums text-white">{value}</p>
    </div>
  );
}

export function VerdictHero() {
  const currency = useLoanStore((s) => s.config.currency);
  const { optimized, savings, breakEven, recommendation } = useDerivedLoan();
  const fmt = (v: string) => formatCurrency(v, currency);
  const hasPlan = toDec(optimized.totals.totalExtra).gt(0);
  const good = recommendation.recommended;

  return (
    <section className="relative overflow-hidden rounded-2xl bg-foreground p-8 text-background shadow-xl md:p-12">
      {/* textures */}
      <div className="dot-pattern pointer-events-none absolute inset-0 opacity-[0.04]" />
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand/20 blur-[120px]" />

      <div className="relative">
        {/* label */}
        <div className="inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/5 px-4 py-1.5">
          <span className="h-2 w-2 rounded-full bg-brand-light animate-pulse-dot" />
          <span className="font-mono text-[11px] uppercase tracking-[0.15em] text-white/70">
            {hasPlan ? "Khuyến nghị" : "Bắt đầu"}
          </span>
        </div>

        {!hasPlan ? (
          <div className="mt-5 flex flex-col items-start gap-5 md:flex-row md:items-center">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand to-brand-light text-white shadow-accent">
              <Sparkles className="h-7 w-7" />
            </div>
            <div>
              <h2 className="font-display text-3xl leading-tight tracking-tight md:text-4xl">
                Thêm khoản trả trước hạn để xem khuyến nghị
              </h2>
              <p className="mt-3 max-w-2xl text-sm text-white/60 md:text-base">
                Vào tab <span className="font-semibold text-white">Trả nợ trước hạn</span> hoặc{" "}
                <span className="font-semibold text-white">Kịch bản</span> để mô phỏng — công cụ sẽ
                tính lãi tiết kiệm, phí phạt và cho biết bạn có nên thực hiện không.
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
            <div className="flex items-start gap-5">
              <div
                className={`grid h-14 w-14 shrink-0 place-items-center rounded-xl text-white shadow-accent ${
                  good ? "bg-gradient-to-br from-brand to-brand-light" : "bg-warning"
                }`}
              >
                {good ? <CheckCircle2 className="h-7 w-7" /> : <XCircle className="h-7 w-7" />}
              </div>
              <div>
                <h2 className="font-display text-2xl leading-tight tracking-tight md:text-[2rem]">
                  {recommendation.headline}
                </h2>
                <p className="mt-3 text-sm text-white/60">
                  {breakEven.months !== null && breakEven.months > 0
                    ? `Hòa vốn sau ${breakEven.months} tháng.`
                    : breakEven.months === 0
                      ? "Không có phí phạt — lợi ích tức thì."
                      : "Không hòa vốn trong thời hạn vay."}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <HeroMetric label="Lãi tiết kiệm" value={fmt(savings.interestSaved)} />
              <HeroMetric label="Tiết kiệm ròng" value={fmt(savings.netSavings)} />
              <HeroMetric label="Rút ngắn" value={`${savings.monthsReduced} tháng`} />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
