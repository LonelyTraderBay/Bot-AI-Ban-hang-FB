import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { validateUiEvidence } from '../../BotSalesAI_Frontend/scripts/validate-ui-evidence.mjs';

const frontendDirectory = 'BotSalesAI_Frontend';
const kitDirectory = 'botsales-kit';
const activeUiEvidence = 'evidence/frontend-ui-improvements/ui-governance-rollout-20261007/S17-current-evidence.json';
const activePlan = 'execution/frontend-plan.json';
const activeLedger = 'execution/frontend-progress.json';
const migrationPath = 'execution/frontend-plan-migrations/FEPLAN-004.json';
const carriedPaths = new Set([activePlan, 'execution/FRONTEND_PLAN_GUIDE.md', 'scripts/progress.mjs']);

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const isHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const inside = (base, target) => {
    const relative = path.relative(base, target);
    return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
};

function resolveInside(base, name) {
    if (typeof name !== 'string' || !name.trim() || path.isAbsolute(name) || /^[A-Za-z]:/.test(name) || name.includes('\\')) {
        throw new Error('Cần đường dẫn tương đối trong workspace.');
    }
    const candidate = path.resolve(base, name);
    if (!inside(base, candidate)) throw new Error('Đường dẫn nằm ngoài workspace.');
    const real = fs.realpathSync(candidate);
    if (!inside(base, real)) throw new Error('Symlink trỏ ra ngoài workspace.');
    return real;
}

function regularFile(base, name) {
    const file = resolveInside(base, name);
    if (!fs.statSync(file).isFile()) throw new Error('Đường dẫn không phải tệp thường.');
    return file;
}

function parseObject(bytes) {
    const parsed = JSON.parse(bytes.toString('utf8'));
    if (!isObject(parsed)) throw new Error('Cần một đối tượng JSON.');
    return parsed;
}

function reportFailure(issues, label, inspect) {
    try {
        return inspect();
    } catch (error) {
        issues.push(label + ': ' + error.message);
        return undefined;
    }
}

function checkHash(issues, label, expected, actual) {
    if (!isHash(expected)) issues.push(label + ': Thiếu hoặc sai định dạng SHA-256 đã ghi.');
    else if (actual !== expected) issues.push(label + ': Lệch SHA-256. Đã ghi ' + expected + ', hiện tại ' + actual + '.');
}

function readCarryForward(kit, ledger, issues) {
    const applied = ledger.migrations?.find(entry => entry?.id === 'FEPLAN-004');
    if (!applied) return {};
    return reportFailure(issues, kitDirectory + '/' + migrationPath, () => {
        if (applied.path !== migrationPath || applied.toPlanSha256 !== ledger.planSha256) {
            throw new Error('FEPLAN-004 không khớp kế hoạch đã đăng ký.');
        }
        const bytes = fs.readFileSync(regularFile(kit, migrationPath));
        if (sha256(bytes) !== applied.sha256) throw new Error('Lệch SHA-256 của migration đã đăng ký.');
        const { planningFingerprints } = parseObject(bytes);
        if (!isObject(planningFingerprints)) throw new Error('Thiếu planningFingerprints.');
        return planningFingerprints;
    }) ?? {};
}

function checkReceipt({ kit, frontend, step, checkpoint, issues, carry, getHash }) {
    const registered = step.evidence;
    const label = checkpoint + ' (' + (registered?.path ?? 'chưa đăng ký hồ sơ') + ')';

    reportFailure(issues, label, () => {
        const bytes = fs.readFileSync(regularFile(kit, registered?.path));
        const receiptHash = sha256(bytes);
        checkHash(issues, label, registered.sha256, receiptHash);
        const receipt = parseObject(bytes);
        if (receipt.taskId + '.' + receipt.stepId !== checkpoint || receipt.result !== 'PASS') {
            issues.push(label + ': Task, bước kiểm hoặc kết quả PASS không khớp đăng ký.');
        }

        const logLabel = label + ' logFile ' + String(receipt.logFile);
        reportFailure(issues, logLabel, () => {
            checkHash(issues, logLabel, receipt.logSha256, getHash(kit, receipt.logFile));
        });

        if (!Array.isArray(receipt.sourceFiles) || !receipt.sourceFiles.length) {
            issues.push(label + ': Thiếu sourceFiles.');
            return;
        }

        const sources = new Map();
        for (const source of receipt.sourceFiles) {
            if (typeof source?.path !== 'string' || !source.path.trim() || !isHash(source.sha256) || sources.has(source.path)) {
                issues.push(label + ': sourceFiles có mục sai định dạng hoặc trùng đường dẫn ' + String(source?.path) + '.');
                continue;
            }
            sources.set(source.path, source.sha256);
            const sourceLabel = label + ' sourceFiles ' + source.path;
            reportFailure(issues, sourceLabel, () => {
                const sharedPrefix = kitDirectory + '/';
                const shared = source.path.startsWith(sharedPrefix);
                const relative = shared ? source.path.slice(sharedPrefix.length) : source.path;
                const actual = getHash(shared ? kit : frontend, relative);
                // Mirror the applied FEPLAN-004 exception for original receipt bytes only.
                const transition = shared && carriedPaths.has(relative) ? carry[relative] : undefined;
                const carried = receiptHash === registered.sha256
                    && transition?.before === source.sha256 && transition?.after === actual;
                if (!carried) checkHash(issues, sourceLabel, source.sha256, actual);
            });
        }
        if (sources.size === receipt.sourceFiles.length) {
            const snapshot = Array.from(sources, ([source, hash]) => source + ':' + hash).sort().join('\n');
            checkHash(issues, label + ' sourceSnapshotSha256', receipt.sourceSnapshotSha256, sha256(snapshot));
        }
    });
}

function uiIssuePath(evidence, issue) {
    const checkIndex = /^checks\[(\d+)\]\.log/.exec(issue)?.[1];
    const artifactIndex = /^baseline\.artifacts\[(\d+)\]/.exec(issue)?.[1];
    const referenced = checkIndex !== undefined
        ? evidence.checks?.[checkIndex]?.log?.path
        : evidence.baseline?.artifacts?.[artifactIndex]?.path;
    return typeof referenced === 'string' ? referenced + ': ' : '';
}

function plannedSteps(plan) {
    if (!Array.isArray(plan.tasks) || !plan.tasks.length) throw new Error('Thiếu danh sách task trong kế hoạch.');
    const expected = new Map();
    for (const task of plan.tasks) {
        if (typeof task?.id !== 'string' || !task.id || expected.has(task.id) || !Array.isArray(task.implementationSteps)) {
            throw new Error('Task trong kế hoạch không hợp lệ.');
        }
        const steps = task.implementationSteps.map(step => step?.id);
        if (!steps.length || new Set(steps).size !== steps.length || steps.some(step => typeof step !== 'string' || !step)) {
            throw new Error(task.id + ': Danh sách checkpoint trong kế hoạch không hợp lệ.');
        }
        expected.set(task.id, new Set(steps));
    }
    return expected;
}

function checkLedgerKeys(issues, ledgerLabel, expected, tasks) {
    for (const [taskId, steps] of expected) {
        if (!Object.hasOwn(tasks, taskId)) {
            issues.push(ledgerLabel + ' ' + taskId + ': Thiếu task đã có trong kế hoạch.');
            continue;
        }
        for (const stepId of steps) {
            if (!Object.hasOwn(tasks[taskId]?.steps ?? {}, stepId)) {
                issues.push(ledgerLabel + ' ' + taskId + '.' + stepId + ': Thiếu checkpoint đã có trong kế hoạch.');
            }
        }
    }
    for (const [taskId, task] of Object.entries(tasks)) {
        const steps = expected.get(taskId);
        if (!steps) issues.push(ledgerLabel + ' ' + taskId + ': Task ngoài kế hoạch hiện hành.');
        else for (const stepId of Object.keys(task?.steps ?? {})) {
            if (!steps.has(stepId)) issues.push(ledgerLabel + ' ' + taskId + '.' + stepId + ': Checkpoint ngoài kế hoạch hiện hành.');
        }
    }
}

/** Read-only inspection of current UI evidence and registered Frontend receipts. */
export function checkEvidence(root) {
    const issues = [];
    let checked = 1;
    const repo = fs.realpathSync(root);
    const uiLabel = frontendDirectory + '/' + activeUiEvidence;
    const ledgerLabel = kitDirectory + '/' + activeLedger;

    reportFailure(issues, uiLabel, () => {
        const evidence = parseObject(fs.readFileSync(regularFile(repo, uiLabel)));
        if (evidence.step !== 'S17') issues.push(uiLabel + ': Hồ sơ hiện hành phải có step S17.');
        for (const issue of validateUiEvidence(evidence, repo)) {
            issues.push(uiLabel + ': ' + uiIssuePath(evidence, issue) + issue);
        }
    });

    const ledger = reportFailure(issues, ledgerLabel, () => {
        const data = parseObject(fs.readFileSync(regularFile(repo, ledgerLabel)));
        if (!isObject(data.tasks) || !Object.keys(data.tasks).length || !Array.isArray(data.migrations ?? [])) {
            throw new Error('Frontend ledger có cấu trúc không hợp lệ.');
        }
        return data;
    });
    if (!ledger) return { checked, issues };

    reportFailure(issues, ledgerLabel, () => {
        const kit = resolveInside(repo, kitDirectory);
        const frontend = resolveInside(repo, frontendDirectory);
        if (path.resolve(kit, ledger.sourceRootRelative ?? '..') !== frontend) {
            throw new Error('sourceRootRelative không khớp workspace Frontend.');
        }

        const planLabel = kitDirectory + '/' + activePlan;
        const planCheck = reportFailure(issues, planLabel, () => {
            const bytes = fs.readFileSync(regularFile(kit, activePlan));
            const actual = sha256(bytes);
            checkHash(issues, planLabel, ledger.planSha256, actual);
            const plan = parseObject(bytes);
            if (plan.planId !== ledger.planId) throw new Error('planId không khớp ledger.');
            return { expected: plannedSteps(plan), matches: ledger.planSha256 === actual };
        });
        if (planCheck) checkLedgerKeys(issues, ledgerLabel, planCheck.expected, ledger.tasks);
        const carry = planCheck?.matches ? readCarryForward(kit, ledger, issues) : {};
        const hashes = new Map();
        const getHash = (base, relative) => {
            const file = regularFile(base, relative);
            if (!hashes.has(file)) hashes.set(file, sha256(fs.readFileSync(file)));
            return hashes.get(file);
        };

        for (const [taskId, task] of Object.entries(ledger.tasks)) {
            if (!isObject(task?.steps) || !Object.keys(task.steps).length) {
                issues.push(ledgerLabel + ' ' + taskId + ': Thiếu steps.');
                continue;
            }
            for (const [stepId, step] of Object.entries(task.steps)) {
                const checkpoint = taskId + '.' + stepId;
                if (!['NOT_STARTED', 'VERIFIED', 'STALE'].includes(step?.status)) {
                    issues.push(ledgerLabel + ' ' + checkpoint + ': Trạng thái không hợp lệ.');
                    continue;
                }
                if (step.status === 'STALE') {
                    issues.push(ledgerLabel + ' ' + checkpoint + ': Hồ sơ STALE ' + (step.evidence?.path ?? '(chưa có hồ sơ)') + '.');
                }
                if (step.status !== 'VERIFIED' && !step.evidence) continue;
                checked++;
                checkReceipt({ kit, frontend, step, checkpoint, issues, carry, getHash });
            }
        }
    });

    return { checked, issues };
}
