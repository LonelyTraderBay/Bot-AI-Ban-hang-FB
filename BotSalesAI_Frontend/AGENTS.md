# BotSales AI frontend

## Scope

Follow the [repository rules](../AGENTS.md), original [AI_RULES.md](AI_RULES.md) and [frontend scope](docs/FRONTEND_SCOPE.md). Read [project context](docs/PROJECT_CONTEXT.md) and kit guides on [architecture](../botsales-kit/docs/02_ARCHITECTURE.md), [API and realtime](../botsales-kit/docs/06_API_AND_REALTIME.md) and [coding standards](../botsales-kit/docs/18_CODING_STANDARDS.md).

Unless deliberately redesigning this workspace, keep its manifest, lockfile, Node/npm configuration, packages, scripts, tests, docs and evidence here.

- Build React/TypeScript in `apps/web`. Never port prototype HTML.
- Use one MUI theme, Query client and Router. Feature modules must not import one another.
- Use MSW only for demos and tests with labeled synthetic data. Exclude mocks from production.

Use canonical [OpenAPI](../botsales-kit/contracts/openapi.json), [routes](../botsales-kit/contracts/route-manifest.json) and [tokens](../botsales-kit/design/tokens.json). Run `npm run generate:check`. Never hand-edit `packages/*/src/generated*`.

## Progress

Use the [FE001–FE028 plan](../botsales-kit/execution/frontend-plan.json) and [ledger](../botsales-kit/execution/frontend-progress.json). Only verified checkpoints earn credit. Revalidate stale tasks in dependency order with whole-task evidence. Never claim progress from plan edits. Leave backend and [full-product records](../botsales-kit/AGENTS.md#sources-and-outputs) untouched.

Changes here affect the `FE001.S01` checksum. Revalidate with kit tools. Never hand-edit the ledger or rewrite past receipts.

## UI changes

- Use only the [UI workflow](docs/FRONTEND_SPACING_STANDARD.md#unified-workflow) v1.29, SPC-001–075. No competing checklists, spacing maps or trackers.
- Resume assigned UI and shared API work at [§16.6](docs/FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status) in [§16 dependency order](docs/FRONTEND_UI_IMPROVEMENT_PLAN.md#steel-plan). Ignore historical next steps. S03–S08 cover only their verified scope.
- Read the [shared catalog](apps/web/src/shared/ui/README.md) before choosing or extending APIs. Verify CURRENT against source and tests. TARGET defines required invariants. Consult [verified patterns](docs/FRONTEND_SPACING_STANDARD.md#verified-ui-patterns) at step 3.
- Before editing source, record the contract, baseline, owner and consumer impact in task evidence. Never use generic style overrides. Check source, browser rendering, behavior and native resize/zoom as applicable. Source checks cannot replace browser tests.

## Verification and handoff

Run `npm run verify` locally. [CI](../.github/workflows/frontend.yml) also requires it. It checks layout and binding, visual tokens, composition, shared API consumers and S17 evidence hashes and coverage. Never waive gates. Strict `FAIL`, `UNKNOWN` or required `NOT_RUN` blocks UI completion. Record, fix and retest failures.

Read [results and limits](evidence/REPORT.md) before reporting builds. Propose Production-Ready or Enterprise-Grade Frontend only with [FE-G01 through FE-G09 evidence](../botsales-kit/execution/FRONTEND_PLAN_GUIDE.md).

Implement, retest and prepare handoff without waiting for backend, owner, manual device tests or hosted CI. Require direct evidence for screen-reader results, hosted CI and branch protection. Mock results cannot verify backend/provider integration or staging. Only the user accepts final delivery.
