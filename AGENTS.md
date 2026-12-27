# BotSales AI repository

## Choose the workspace

[Frontend and Backend](README.md) are separate npm workspaces. Run npm in the owning workspace.

Before investigating, check `git status` and read this file plus the nearest `AGENTS.md` for each affected path. Local rules take precedence within their scope.

- [Frontend](BotSalesAI_Frontend/AGENTS.md) owns the React/TypeScript app and packages.
- [Backend](BotSalesAI_Backend/AGENTS.md) owns all server, worker and database implementation.
- [Kit](botsales-kit/AGENTS.md) owns shared specifications, contracts, design tokens, the frontend tracker and kit release tools.
- Keep workflows in `.github/`. Match filters, working directories, lockfiles and artifacts to each workspace.

## Protect existing work

- Preserve staged, unstaged and untracked changes. Never reset, clean, bulk-stage or commit unrelated work.
- Allow one writer per file or shared resource, including contracts and ledgers.
- Keep instructions and distribution files package-local. Moving or removing `AI_RULES.md` requires release, checksum and validation updates.
- Edit sources only. Regenerate derived files with their owning tools. Before moving files, trace and update references, generated outputs, workflow filters and package commands together.
- Follow [evidence retention rules](BotSalesAI_Frontend/evidence/README.md) before cleanup. Keep CI, test, tracker and checksum inputs. Before moving historical evidence, test recovery and compare SHA-256 hashes. Preserve its original context.

## Change code or behavior

Use these steps for code and any behavior-affecting tests, contracts, configuration or workflows.

1. Skip graph maintenance for prose-only edits. For code impact, use the absolute checkout root as Graphify MCP `project_path` on every call. Check `graph_stats` against HEAD and inspect local changes. The optional `post-commit` hook runs `graphify update .` in the background for recognized code or configuration changes with an existing index. Let a pending update finish. If still stale, refresh the correct index on demand when authorized, then recheck via MCP. Avoid watchers and per-commit rebuilds. Trace symbols, callers, imports and indirect consumers across workspaces. Verify against source, local changes, contracts and tests. Record paths, affected flows and checks. If the graph, MCP, required delegation or review is unavailable, or impact is unclear, await user direction before editing, delegating or switching methods. Git and `rg` can support read-only investigation. Use CLI fallback only when authorized.
2. Follow the personal Engineering Workflow where available. **Fast Path** covers verified low-risk local fixes. Plan inline, implement directly and assign one independent reviewer subagent. Otherwise use **Full Path**. Save the plan alongside existing plans with dependencies, behavior to preserve, test commands and expected results. Confirm unless approved or waived. Delegate sequentially with verified findings and acceptance criteria. Require a diff, test results and independent review per task. Parallelize independent reads only.
3. Record a baseline before refactoring. For reproducible bugs, confirm the regression test fails before the fix and passes afterward. Independently review the integrated diff and rerun checks in every affected workspace after fixes.

## Report results

Check documentation links, paths and consistency. For structural edits, also check references and run workspace validators or generators. Report impact, commands, results, skipped checks and uncertainties. Static checks cannot prove runtime behavior.

For an authorized push, [check the worktree hook](README.md#kiểm-trước-push). With it enabled, let `git push` run the checks once. Otherwise, run `node .github/scripts/pre-push-check.mjs` at the root before pushing. Use `--plan` for a preview only.
