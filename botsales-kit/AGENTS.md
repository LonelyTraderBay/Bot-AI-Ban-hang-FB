# BotSales AI kit

## Scope

These rules apply only inside the kit. Follow the [host repository rules](../AGENTS.md) and apply [Universal AI_RULES.md](AI_RULES.md) unchanged. Before coding, read [START_HERE.md](START_HERE.md), [AI_RULES_PROJECT.md](AI_RULES_PROJECT.md) and [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md). [Runtime policy](docs/27_RUNTIME_POLICY.md) governs product behavior separately.

## Sources and outputs

- Use `contracts/*.json` as canonical inputs except generated `operation-index.json`. Regenerate DTOs, YAML and reports from source.
- Keep Graphite Gold dark-only under [ADR-VIS-021](design/decision.json). Take exact colors only from [tokens](design/tokens.json). Never reopen palette selection or add another theme.
- Use the [frontend plan](execution/frontend-plan.json) and [ledger](execution/frontend-progress.json). Run `node scripts/progress.mjs` here with `validate`, `status` or `next`. Use `report` to regenerate `IMPLEMENTATION_PLAN.md` and task sheets from these sources and the [guide](execution/FRONTEND_PLAN_GUIDE.md).
- Keep full-product `execution/plan.json`, `execution/progress.json`, `execution/tasks/T*.md` and `execution/PROGRESS.*` read-only. Use `--full-product` only for `validate`, `status` or `next`.

## Frontend impact in this repository

Follow the [frontend rules](../BotSalesAI_Frontend/AGENTS.md) and [scope](../BotSalesAI_Frontend/docs/FRONTEND_SCOPE.md). For UI changes, use the [UI standard](../BotSalesAI_Frontend/docs/FRONTEND_SPACING_STANDARD.md#unified-workflow), [catalog](../BotSalesAI_Frontend/apps/web/src/shared/ui/README.md), [§16 dependencies](../BotSalesAI_Frontend/docs/FRONTEND_UI_IMPROVEMENT_PLAN.md#steel-plan), [§16.6 status](../BotSalesAI_Frontend/docs/FRONTEND_UI_IMPROVEMENT_PLAN.md#ui-rollout-status) and [current evidence](../BotSalesAI_Frontend/evidence/REPORT.md). The [audit](../BotSalesAI_Frontend/evidence/frontend-ui-improvements/ui-governance-unified-20261006/REPORT.md) and [preimplementation review](../BotSalesAI_Frontend/docs/FRONTEND_UI_IMPROVEMENT_PLAN.md#preimplementation-review-20261007) are historical.

Use `prototype/` only for UI review. Mock acceptance requires the React app and tests. It cannot verify backend or provider integration.

## Packaging

Before upgrading, read [release.json](release.json) and [UPGRADE.md](UPGRADE.md) for adoption and validation. Run `node scripts/validate-kit.mjs` only on a separate copy because it rewrites evidence. Leave the historical ZIP untouched except for migration comparisons.
