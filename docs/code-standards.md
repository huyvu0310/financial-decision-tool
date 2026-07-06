# Code Standards & Conventions

## File & Directory Naming

- **TypeScript/React files:** `kebab-case.ts` or `kebab-case.tsx`
- **Directories:** `kebab-case/`
- **Components:** Descriptive names; component file = PascalCase export (e.g., `early-repayment-manager.tsx` exports `EarlyRepaymentManager`)
- **Utility/engine files:** `lowercase-kebab.ts` (e.g., `loan-engine.ts`, `interest-engine.ts`)

Example structure:
```
src/
  lib/
    loan-engine/
      decimal-config.ts
      interest-engine.ts
      loan-engine.ts
  components/
    config/
      loan-config-form.tsx
    analysis/
      what-if-panel.tsx
```

## File Size

- **Target:** Keep files under 200 lines of code for maintainability
- **Strategy:** Break large files into focused modules (e.g., `loan-engine.ts` + `interest-engine.ts` rather than one 500-line `engine.ts`)
- **Test files:** No limit; tests are documentation

## TypeScript

- **Mode:** Strict (`tsconfig.json` enforces strict null checks, noImplicitAny, etc.)
- **Types:** Prefer explicit type annotations on exported functions
- **Enums:** Use `type` unions, not `enum` (e.g., `type RepaymentMethod = "emi" | "equal-principal"`)
- **Imports:** Use `import type` for type-only imports

Example:
```typescript
import type { LoanConfig, Schedule } from "./types";
import { Decimal } from "./decimal-config";

export function generateSchedule(config: LoanConfig): Schedule {
  // ...
}
```

## Money Discipline

**Rule:** All monetary values are `string` on the wire (LocalStorage, props, JSON), `Decimal` internally.

### String (Wire Format)
- `LoanConfig.amount: "1500000000"` — decimal string
- Roundtrips safely through JSON
- No IEEE 754 float error

### Decimal (Internal)
- Parse once: `const bal = toDec(config.amount)`
- All math in Decimal
- Return string: `fromDec(interest)`

Example:
```typescript
const balance = toDec("1500000000");
const rate = toDec("6.8");
const monthly = rate.div(100).div(12);
const interest = balance.times(monthly);
const interestStr = fromDec(interest);
```

### Helpers in `money.ts`
- `toDec(str: string): Decimal` — parse string to Decimal
- `fromDec(dec: Decimal): string` — format Decimal to string (8 decimal places)
- `clampZero(dec: Decimal): Decimal` — clamp tiny positives to zero (for rounding artifacts)

## Dates

- **Wire format:** ISO 8601 strings (e.g., `"2026-06-29"`)
- **Internal:** JavaScript `Date` objects for arithmetic
- **Helpers in `date.ts`:**
  - `parseDate(iso: string): Date` — **THROWS** on an invalid ISO string (see
    "Date Safety" below); every caller feeding user/persisted data through it
    must have already validated ISO-ness upstream
  - `toISODate(date: Date): string`
  - `addMonthsISO(iso: string, months: number): string`
  - `monthsBetween(start: string, end: string): number`
  - `loanYearOf(startISO: string, dateISO: string): number`
  - `formatDate(iso)` / `formatMonthYear(iso)` — **LENIENT**: catch `parseDate`'s
    throw and degrade to `"—"`, for display-only contexts

Example:
```typescript
const startDate = "2026-06-29";
const paymentDate = addMonthsISO(startDate, 6);  // "2026-12-29"
const months = monthsBetween(startDate, "2027-06-29");  // 12
```

### Date Safety (F4 Critical)

`parseDate` throwing is a deliberate determinism guarantee (the engine must
never silently substitute "today" for a bad date, corrupting a schedule
non-reproducibly) — but it is safe ONLY because every entry point that feeds
external data into the engine validates ISO-ness FIRST:
1. **Import** — `io/json-state.ts`'s `isIsoDate()` rejects bad dates with a
   clear `ImportError` before the value ever reaches the store.
2. **Rehydrate/migrate** — `store/normalize-persisted-state.ts` re-validates
   on every LocalStorage load (not just import), coercing/dropping bad dates,
   because Zustand's `persist` middleware bypasses the import validator.
3. **Display** — `formatDate`/`formatMonthYear` catch the throw and degrade
   to `"—"` rather than crashing render.

When adding a NEW date field anywhere in `PersistedState` (loan config,
savings account, cash requirement, house plan, …), you MUST add validation at
BOTH layer 1 and layer 2 above, or a single malformed value can crash the
Schedule/Savings/House tab the moment an engine call touches it.

### Day-Count Convention (savings-engine, PRD §23)

Term-deposit interest uses **Actual/365 SIMPLE** interest — deliberately
different from `loan-engine`'s monthly-compounding math, because Vietnamese
term deposits never compound:

```
interest = principal × ratePct / 100 × daysHeld / 365
```

- **Day counting:** `differenceInCalendarDays` (integer, timezone-safe) via
  `savings-engine/term-deposit-engine.ts`'s local `daysBetween()` — a
  deliberate local re-export rather than adding to `loan-engine/date.ts`
  (owned by a different phase), built on the same `parseDate` leaf so
  malformed-ISO handling stays identical between both engines.
- **Deposit-exclusive, maturity-inclusive:** the deposit day itself does NOT
  count toward days-held; the maturity day DOES — i.e. `daysHeld ===
  fullTermDays(account)` is the exact moment an account reaches maturity.
  Always pass "today" as a date-only ISO string (`toISODate(new Date())`),
  never a `Date` with a time-of-day component, or accrual becomes TZ-dependent.
- **Payout timing vs. total amount:** `interestPayout` ("at-maturity" /
  "monthly" / "quarterly") affects ONLY when interest is credited in a
  cash-flow projection (`house-purchase-cashflow.ts`) — the TOTAL interest
  earned over the full term is always the same Actual/365 simple-interest
  figure regardless of payout schedule.

## Engine Purity

**Rule:** Functions in `src/lib/loan-engine/` are pure—no side effects, no React imports.

- No `import React`
- No `import from "react"`
- No `import from "next"`
- No `setInterval`, `fetch`, `localStorage` calls
- **Input:** TypeScript types
- **Output:** TypeScript types
- **Testable:** Unit test without a browser

Rationale: Reusable across web, mobile, backend, scripting.

## React Components

### Client Components (Default)
```typescript
"use client";
import { useLoanStore } from "@/store/use-loan-store";

export function MyComponent() {
  const config = useLoanStore(s => s.config);
  return <div>{/* render */}</div>;
}
```

- Use `"use client"` at top
- Hooks allowed (`useCallback`, `useMemo`, store selectors)
- Props passed from parent

### Hydration Guard
```typescript
export function HydratedComponent() {
  const hasHydrated = useLoanStore(s => s.hasHydrated);
  if (!hasHydrated) return null;
  return <ActualComponent />;
}
```

Use when component reads store state that needs to survive hydration.

### No Math in Components
❌ **Don't:**
```typescript
const netSavings = Number(interestSaved) - Number(penalty);
```

✅ **Do:**
```typescript
const { netSavings } = useDerived().savings;  // from hook, pre-computed
```

## State Management

### Store (`use-loan-store.ts`)
- Stores **inputs only:** config, early repayments, scenarios, investment params
- Persists to `localStorage:loan-store`
- Use selectors: `useLoanStore(s => s.config)`

### Derived Hook (`use-derived.ts`)
- Calls engine functions on every input change (via useMemo)
- Returns computed schedules, metrics, recommendations
- Never persisted; always fresh

Example:
```typescript
const derived = useDerived();
const { schedule, savings, metrics, recommendation } = derived;
```

## Error Handling

- **Engine functions:** Return valid results or throw with clear message
  - "Invalid configuration: loan term must be > 0"
  - "Interest rate out of range"
- **UI components:** Wrap in try-catch at boundary; show fallback UI
- **No silent failures:** Avoid returning undefined/null; throw or return error type

## Imports

### Absolute paths (configured in `tsconfig.json`)
```typescript
import { ... } from "@/lib/loan-engine";
import { ... } from "@/components/ui/button";
import { useLoanStore } from "@/store/use-loan-store";
```

Not:
```typescript
import { ... } from "../../../lib/loan-engine";  // ❌ relative
```

### Import order
1. External packages (`react`, `zustand`, `decimal.js`)
2. Absolute app paths (`@/lib`, `@/components`, `@/store`)
3. Type imports (`import type { ... }`)

## Comments

- **Complex logic:** Document the "why", not the "what"
- **Engine functions:** JSDoc header explaining inputs/outputs
- **Tricky calculations:** Inline comment with formula or reference (e.g., "EMI = P * r * (1+r)^n / ((1+r)^n - 1)")
- **Avoid:** Over-obvious comments ("increment i by 1")

Example:
```typescript
/**
 * Compute monthly EMI for a given principal, monthly rate, and remaining months.
 * Formula: EMI = P * r * (1+r)^n / ((1+r)^n - 1)
 */
function computeEmi(balance: Decimal, mRate: Decimal, n: number): Decimal {
  if (n <= 0) return balance;
  if (mRate.isZero()) return balance.div(n);
  const factor = mRate.plus(1).pow(n);
  return balance.times(mRate).times(factor).div(factor.minus(1));
}
```

## Testing

- **Test runner:** Vitest
- **Location:** `src/lib/loan-engine/*.test.ts`
- **Naming:** Filename + `.test.ts` suffix
- **Coverage:** Engine math only (no snapshot tests)

Example:
```typescript
import { describe, it, expect } from "vitest";
import { computeEmi } from "./loan-engine";

describe("loan-engine", () => {
  it("should compute EMI correctly", () => {
    const emi = computeEmi(toDec("1000000"), toDec("0.068").div(100).div(12), 360);
    expect(emi).toBeDefined();
  });
});
```

Run tests:
```bash
npm run test           # run once
npm run test:watch    # watch mode
```

All tests must pass before committing.

## Build & Lint

### TypeScript Check
```bash
npm run typecheck    # tsc --noEmit
```
Must pass; strict mode enforced.

### Linting
```bash
npm run lint         # ESLint via Next.js
```
Fix issues before commit.

### Build
```bash
npm run build        # Next.js static build
```
Must produce valid `.next/` output.

## Commit Messages

- Use conventional commits: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`
- Keep focused on actual code changes
- No AI references
- Example: `feat: add break-even analysis to metrics engine`

## Decimal.js Configuration

Configured in `src/lib/loan-engine/decimal-config.ts`:
```typescript
import Decimal from "decimal.js";

Decimal.set({
  precision: 20,
  rounding: Decimal.ROUND_HALF_UP,
  toExpNeg: -7,
  toExpPos: 21,
});

export { Decimal };
```

All engine modules import from this; ensures consistent rounding behavior across codebase.

## No Backend, No API Routes

- App is static frontend only
- `src/app/api/` directory does not exist
- No fetch() calls to external APIs
- Data lives in browser LocalStorage
- Sharing via JSON export/import only

## Environment

- No `.env` secrets (app is public)
- No API keys in code
- Configuration is user-entered (loan amount, rates, etc.)

## Responsive Design

- Mobile-first TailwindCSS
- `lg:` breakpoint for tablet/desktop layout
- Charts responsive via Recharts
- Tables use overflow scroll on small screens
- Test manually on phone & desktop

Example:
```typescript
<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
  <Chart1 />
  <Chart2 />
</div>
```

## Accessibility (a11y)

- Use semantic HTML (`<button>`, `<label>`, `<table>`)
- shadcn/ui components built on Radix UI (accessible primitives)
- ARIA labels where needed
- Keyboard navigable (tabs, focus outlines)

## IDE & Developer Experience

- **Recommended:** VS Code + TypeScript + ESLint extensions
- **Format on save:** Configured in `.eslintrc.json` (Next.js defaults)
- **Type hints:** Full IntelliSense for imports from `@/lib/loan-engine/index.ts`
- **Debugging:** Use browser DevTools; engine is pure (easy to step through)

## Common Patterns

### Using the Store
```typescript
const config = useLoanStore(s => s.config);
const updateConfig = useLoanStore(s => s.setConfig);
```

### Using Derived
```typescript
const { schedule, savings, metrics } = useDerived();
```

### Money Math
```typescript
const balance = toDec(config.amount);
const monthly = monthlyRate(interestRate);
const interest = balance.times(monthly);
const result = fromDec(interest);
```

### Date Arithmetic
```typescript
const nextMonth = addMonthsISO("2026-06-29", 1);  // "2026-07-29"
const elapsed = monthsBetween("2026-01-01", "2026-12-31");  // 11
```

### Exporting Results
```typescript
export interface MyResult {
  value: string;   // decimal string for JSON
  unit: string;
}

function compute(): MyResult {
  return {
    value: fromDec(result),
    unit: "VND"
  };
}
```

## Anti-Patterns

❌ **Don't:**
- Use `any` type
- Mix `number` and `Decimal` in calculations
- Import React in `loan-engine/` modules
- Call UI-layer functions from engine
- Cache computed results (they go stale)
- Use `localStorage` in engine functions
- Float arithmetic for money

✅ **Do:**
- Use explicit types
- Parse string → Decimal once; stay in Decimal
- Keep engine pure
- Let useMemo handle recomputation
- Store inputs, compute results on-demand
- Persist via Zustand with `persist` middleware
- String money on the wire, Decimal internally
