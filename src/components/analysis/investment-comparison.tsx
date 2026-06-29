"use client";
import React, { useState, useMemo } from "react";
import { useLoanStore } from "@/store/use-loan-store";
import { useHydrated } from "@/store/use-derived";
import { compareRepayVsInvest, formatCurrency, sanitizeMoneyInput } from "@/lib/loan-engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

/**
 * Investment comparison — inputs bound to investmentParams via setInvestmentParams.
 * Local "amount to deploy" state (defaults to 300,000,000 VND).
 * Calls compareRepayVsInvest → renders Repay vs Invest table + recommendation.
 */
export function InvestmentComparison() {
  const hydrated = useHydrated();
  const config = useLoanStore((s) => s.config);
  const params = useLoanStore((s) => s.investmentParams);
  const setInvestmentParams = useLoanStore((s) => s.setInvestmentParams);
  const currency = config.currency;

  const [deployAmount, setDeployAmount] = useState("300000000");

  const result = useMemo(() => {
    const clean = sanitizeMoneyInput(deployAmount);
    if (clean === null || parseFloat(clean) <= 0) return null;
    try {
      return compareRepayVsInvest(config, clean, params);
    } catch {
      return null;
    }
  }, [config, params, deployAmount]);

  if (!hydrated) {
    return <div className="h-48 animate-pulse rounded bg-muted" />;
  }

  const fmt = (v: string) => formatCurrency(v, currency);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Repay vs Invest</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Parameter inputs */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <ParamInput
            id="inv-return"
            label="Expected Return %"
            value={params.expectedReturn}
            onCommit={(v) => setInvestmentParams({ expectedReturn: v })}
            min={0}
            step={0.1}
          />
          <ParamInput
            id="inv-tax"
            label="Tax on Gains %"
            value={params.tax}
            onCommit={(v) => setInvestmentParams({ tax: v })}
            min={0}
            step={0.5}
          />
          <ParamInput
            id="inv-inflation"
            label="Inflation %"
            value={params.inflation}
            onCommit={(v) => setInvestmentParams({ inflation: v })}
            min={0}
            step={0.1}
          />
          <ParamInput
            id="inv-horizon"
            label="Horizon (Years)"
            value={params.horizonYears}
            onCommit={(v) => setInvestmentParams({ horizonYears: v })}
            min={1}
            step={1}
          />
          <div className="space-y-1">
            <Label htmlFor="inv-deploy">Deploy Amount</Label>
            <Input
              id="inv-deploy"
              type="text"
              inputMode="numeric"
              value={deployAmount}
              onChange={(e) => setDeployAmount(e.target.value)}
              placeholder="300000000"
            />
          </div>
        </div>

        {/* Comparison table */}
        {result ? (
          <>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Metric</TableHead>
                    <TableHead className="text-right">Repay Early</TableHead>
                    <TableHead className="text-right">Invest Instead</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="text-sm text-muted-foreground">Interest Paid</TableCell>
                    <TableCell className="text-right tabular-nums text-sm">{fmt(result.repay.interestPaid)}</TableCell>
                    <TableCell className="text-right tabular-nums text-sm">{fmt(result.invest.interestPaid)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-sm text-muted-foreground">Investment Gain</TableCell>
                    <TableCell className="text-right tabular-nums text-sm">{fmt(result.repay.investmentGain)}</TableCell>
                    <TableCell className="text-right tabular-nums text-sm">{fmt(result.invest.investmentGain)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-sm text-muted-foreground">Loan Balance</TableCell>
                    <TableCell className="text-right tabular-nums text-sm">{fmt(result.repay.loanBalance)}</TableCell>
                    <TableCell className="text-right tabular-nums text-sm">{fmt(result.invest.loanBalance)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-sm font-medium">Net Worth Delta</TableCell>
                    <TableCell className="text-right tabular-nums text-sm font-semibold">{fmt(result.repay.netWorth)}</TableCell>
                    <TableCell className="text-right tabular-nums text-sm font-semibold">{fmt(result.invest.netWorth)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>

            {/* Recommendation */}
            <div className="flex items-start gap-3 rounded-lg border p-3 bg-muted/30">
              <Badge
                variant={result.recommendation === "repay" ? "default" : "secondary"}
                className={result.recommendation === "repay" ? "bg-green-600 hover:bg-green-600 shrink-0" : "shrink-0"}
              >
                {result.recommendation === "repay" ? "Repay Early" : "Invest"}
              </Badge>
              <p className="text-sm text-muted-foreground">{result.rationale}</p>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Enter a valid deploy amount to see the comparison.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/** Inline numeric param input with commit-on-blur. */
function ParamInput({
  id,
  label,
  value,
  onCommit,
  min,
  step,
}: {
  id: string;
  label: string;
  value: number;
  onCommit: (v: number) => void;
  min?: number;
  step?: number;
}) {
  const [local, setLocal] = useState(String(value));

  // Sync when store updates externally
  React.useEffect(() => {
    setLocal(String(value));
  }, [value]);

  function commit(raw: string) {
    const n = parseFloat(raw);
    if (!isNaN(n) && n >= (min ?? 0)) onCommit(n);
    else setLocal(String(value));
  }

  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        min={min}
        step={step}
        value={local}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
      />
    </div>
  );
}
