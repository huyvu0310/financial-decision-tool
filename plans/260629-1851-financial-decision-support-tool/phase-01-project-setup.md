# Phase 01 — Project Setup & Scaffolding

**Priority:** Critical · **Status:** not-started · **Depends on:** —

## Overview
Stand up the Next.js App Router project with the full PRD stack and the folder layout that
enforces engine/UI separation. No features yet — just a compiling skeleton.

## Requirements
- Next.js (App Router) + React + TypeScript, strict mode.
- TailwindCSS + shadcn/ui initialized.
- Deps: `zustand`, `recharts`, `decimal.js`, `date-fns`.
- Dev/test: `vitest` (engine unit tests, minimal scope).
- App is client-rendered (no SSR data needs); LocalStorage means most pages are `"use client"`.

## Steps
1. `npx create-next-app@latest` — TS, Tailwind, App Router, `src/` dir, import alias `@/*`.
2. Init shadcn/ui (`npx shadcn@latest init`); add base components as needed later (button, card, input, table, dialog, tabs, select).
3. Install runtime deps + `vitest` + `@vitejs/plugin-react`.
4. Configure Decimal.js global precision once in `src/lib/loan-engine/decimal-config.ts` (e.g. `Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP })`).
5. Create folder skeleton (below). Add `vitest.config.ts`.
6. Add npm scripts: `dev`, `build`, `lint`, `test`. Verify `npm run build` passes.

## Folder structure (target)
```
src/
  app/                      # routes (dashboard, scenarios, etc.)
  components/               # UI (shadcn + composed)
  lib/
    loan-engine/            # PURE functions, no React import
      decimal-config.ts
      types.ts              # phase 02
      money.ts date.ts      # phase 02
      interest-engine.ts    # phase 03
      penalty-engine.ts     # phase 04
      loan-engine.ts        # phase 05
      metrics-engine.ts     # phase 06
      scenario-engine.ts    # phase 07
      investment-engine.ts  # phase 07
      chart-engine.ts       # phase 07
      index.ts              # public barrel
  store/                    # zustand (phase 08)
```

## Success criteria
- `npm run build` and `npm run dev` succeed; blank page renders.
- `npm run test` runs (even with zero tests).
- ESLint rule (or convention noted) that `lib/loan-engine/**` must not import from `react`/`next`.

## Todo
- [ ] create-next-app scaffold
- [ ] shadcn/ui init
- [ ] install deps + vitest
- [ ] decimal-config + folder skeleton
- [ ] scripts + build verification
