---
title: Loan Optimization & Financial Decision Planner
status: completed
created: 2026-06-29
completed: 2026-06-29
branch: feat/financial-decision-tool
result: All 12 phases implemented + reviewed. 58 tests passing, tsc clean, build passes. Code review CRITICAL/HIGH/MEDIUM findings resolved (effective-cost nominal labeling, import validation hardened, money-input float-leak fixed). Docs in docs/.
scope: Full PRD — all features
decisions:
  currency: VND default, switchable (no FX conversion)
  testing: minimal — engine math only, skip formal UI tests
blockedBy: []
blocks: []
---

# Loan Optimization & Financial Decision Planner — Implementation Plan

Frontend-only web app (no backend) that simulates home loans and answers decision
questions: pay interest over lifetime, repay early vs invest, is the penalty worth it,
how much interest saved, how many months shortened, which strategy maximizes net worth.

**Stack:** Next.js (App Router) · React · TypeScript · TailwindCSS · shadcn/ui · Zustand ·
Recharts · Decimal.js · date-fns. Persist to LocalStorage. No backend.

**Core architectural rule (PRD §21):** ALL calculations live in `src/lib/loan-engine/` as
**pure functions** with zero UI dependency. UI never does math — it reads engine output.

## Phases

| # | Phase | Status | Depends on |
|---|-------|--------|-----------|
| 01 | [Project setup & scaffolding](phase-01-project-setup.md) | ✅ done | — |
| 02 | [Domain types & money/date primitives](phase-02-types-and-primitives.md) | ✅ done | 01 |
| 03 | [Interest engine](phase-03-interest-engine.md) | ✅ done | 02 |
| 04 | [Penalty engine](phase-04-penalty-engine.md) | ✅ done | 02 |
| 05 | [Loan engine — amortization & recalculation](phase-05-loan-engine.md) | ✅ done | 03, 04 |
| 06 | [Metrics engine — NPV, IRR, savings, break-even](phase-06-metrics-engine.md) | ✅ done | 05 |
| 07 | [Scenario, investment & chart engines](phase-07-scenario-investment-chart-engines.md) | ✅ done | 05, 06 |
| 08 | [State management & LocalStorage persistence](phase-08-state-persistence.md) | ✅ done | 02 |
| 09 | [UI — config forms & dashboard](phase-09-ui-config-dashboard.md) | ✅ done | 05, 08 |
| 10 | [UI — schedule timeline, charts, early repayment](phase-10-ui-timeline-charts-repayment.md) | ✅ done | 07, 09 |
| 11 | [UI — scenarios, what-if, break-even, investment, recommendations](phase-11-ui-scenarios-whatif-recommendation.md) | ✅ done | 07, 10 |
| 12 | [Import/export & engine tests & polish](phase-12-import-export-tests-polish.md) | ✅ done | 11 |

## Build order rationale

Engine before UI (PRD §21). Within the engine: types → interest + penalty (independent leaves)
→ loan amortization (composes them) → metrics (reads schedules) → scenario/investment/chart
(orchestrate engine). State layer (08) is independent of the engine and can be built in parallel
with engine phases. UI phases (09–11) consume the finished engine via the store.

## Key dependencies / risks

- **Floating-rate recalculation** (03→05): when base rate changes mid-loan, future EMI must
  recompute on remaining balance + remaining term. This is the trickiest correctness point.
- **IRR convergence** (06): iterative solver (bisection + Newton) must handle no-root / multiple-root
  edge cases gracefully.
- **Decimal everywhere** (02): a single `number` slip in the engine reintroduces float drift. Enforce
  a `Money` type discipline from phase 02.

## Definition of done

All PRD sections (§4–§20) functional. Engine is pure & framework-free (reusable library per §21).
Data persists across reload. JSON/CSV import-export works. Engine math unit-tested.
