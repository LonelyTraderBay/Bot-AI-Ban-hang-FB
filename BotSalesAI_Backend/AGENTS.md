# BotSales AI backend

## Scope

Read the [repository rules](../AGENTS.md) and [backend plan](BACKEND_PLAN.md) for BE progress. Identify the task, owning module and paths before editing.

Keep all backend implementation, manifests, lockfile, dependencies, TypeScript configuration, fixtures, scripts, runbooks and evidence in `BotSalesAI_Backend/`. Resolve kit references to `apps/api`, `apps/worker` and `infra` here.

| Path | Responsibility |
| --- | --- |
| `apps/api/` | HTTP routes, webhooks, authentication, business modules, transactions and service adapters |
| `apps/api/prisma/` | Schema, migrations and seeds |
| `apps/worker/` | Startup, schedules and queues using public business interfaces shared with the API |
| `tests/` | Contract, PostgreSQL integration, authorization, worker and cross-module tests. Unit tests may sit beside their modules. |
| `scripts/`, `infra/` | Build, generation, checks, migrations and backend infrastructure |

Exchange data with the frontend through APIs and events. Generate or validate backend outputs here against the kit’s [OpenAPI](../botsales-kit/contracts/openapi.json), [events](../botsales-kit/contracts/events.schema.json), [routes](../botsales-kit/contracts/route-manifest.json) and [permissions](../botsales-kit/contracts/permission-catalog.json).

## Verification and handoff

For backend code changes, run `npm run verify` here as [backend CI](../.github/workflows/backend.yml) does. Its lint step runs [check-boundaries.mjs](scripts/check-boundaries.mjs) to check the working directory, manifests, toolchain and lockfile, flag misplaced Nest routes and reject frontend imports (including mocks), local imports outside this workspace and private cross-module imports.

Run affected integration tests from the BE plan. Review added, changed and moved files. Explain each coordinated change outside this workspace.
