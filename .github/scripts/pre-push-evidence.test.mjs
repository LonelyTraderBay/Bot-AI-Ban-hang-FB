import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { planningCarry } from '../../botsales-kit/scripts/planning-fingerprints.mjs';
import { checkEvidence } from './pre-push-evidence.mjs';

const FE = 'BotSalesAI_Frontend/';
const KIT = 'botsales-kit/';
const planFile = KIT + 'execution/frontend-plan.json';
const ledgerFile = KIT + 'execution/frontend-progress.json';
const uiManifest = FE + 'evidence/frontend-ui-improvements/ui-governance-rollout-20261007/S17-current-evidence.json';
const receiptFile = 'execution/frontend-evidence/FE001/S01.json';
const logFile = 'execution/frontend-evidence/FE001/check.log';
const migrationFile = 'execution/frontend-plan-migrations/FEPLAN-004.json';
const sourceFile = 'apps/web/src/sample.ts';
const sha = contents => createHash('sha256').update(contents).digest('hex');

function fixture(t) {
    const temp = fs.realpathSync(os.tmpdir());
    const prefix = 'botsales-pre-push-evidence-';
    const root = fs.mkdtempSync(path.join(temp, prefix));
    t.after(() => {
        assert.equal(path.dirname(fs.realpathSync(root)), temp);
        assert(path.basename(root).startsWith(prefix));
        fs.rmSync(root, { recursive: true, force: true });
    });

    const put = (relative, content) => {
        const file = path.join(root, relative);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const contents = typeof content === 'string' ? content : JSON.stringify(content) + '\n';
        fs.writeFileSync(file, contents);
        return sha(contents);
    };

    const planHash = put(planFile, { planId: 'test', tasks: [{ id: 'FE001', implementationSteps: [{ id: 'S01' }] }] });
    const sourceHash = put(FE + sourceFile, 'export const sample = 1;\n');
    const logHash = put(KIT + logFile, 'fixture passed\n');
    put(uiManifest, {
        schemaVersion: 1,
        step: 'S17',
        scope: 'test',
        status: 'IN_PROGRESS',
        recordedAt: '2026-12-01T12:00:00Z',
        knownLimits: ['fixture'],
        baseline: { status: 'N/A', reason: 'fixture' },
        coverage: [{ name: 'fixture', expected: 1, observed: 1, missing: 0, result: 'COMPLETE' }],
        checks: [{
            id: 'fixture',
            command: 'fixture',
            expected: 'same',
            observed: 'same',
            result: 'PASS',
            exitCode: 0,
            log: { path: KIT + logFile, sha256: logHash },
        }],
        sourceFingerprints: { [FE + sourceFile]: sourceHash },
    });

    const receipt = {
        taskId: 'FE001',
        stepId: 'S01',
        result: 'PASS',
        sourceFiles: [{ path: sourceFile, sha256: sourceHash }],
        logFile,
        logSha256: logHash,
    };
    const ledger = {
        planId: 'test',
        planSha256: planHash,
        sourceRootRelative: '../BotSalesAI_Frontend',
        tasks: {
            FE001: { steps: { S01: { status: 'VERIFIED', evidence: { path: receiptFile } } } },
        },
        migrations: [],
    };
    const register = () => {
        receipt.sourceSnapshotSha256 = sha(receipt.sourceFiles.map(file => file.path + ':' + file.sha256).sort().join('\n'));
        ledger.tasks.FE001.steps.S01.evidence.sha256 = put(KIT + receiptFile, receipt);
        put(ledgerFile, ledger);
    };

    register();
    return { root, put, receipt, ledger, register };
}

test('checks only current S17 and registered frontend receipts', t => {
    const { root, put } = fixture(t);
    put(FE + 'evidence/history/S19-bad-archive.json', '{broken');
    put(KIT + 'execution/frontend-evidence/old-unregistered.json', '{broken');
    assert.deepEqual(checkEvidence(root), { checked: 2, issues: [] });
});

test('reports changed source, log, and receipt with their paths', t => {
    const { root, put, receipt } = fixture(t);
    put(FE + sourceFile, 'edited source\n');
    put(KIT + logFile, 'edited log\n');
    put(KIT + receiptFile, { ...receipt, observed: 'edited receipt' });
    const { checked, issues } = checkEvidence(root);
    const report = issues.join('\n');
    assert.equal(checked, 2);
    assert.ok(report.includes(uiManifest), report);
    assert.ok(report.includes(receiptFile), report);
    assert.ok(report.includes(sourceFile), report);
    assert.ok(report.includes(logFile), report);
    assert.match(report, /SHA-256/);
});

test('reports missing registered files and malformed records', t => {
    const { root, put, receipt, register } = fixture(t);
    fs.unlinkSync(path.join(root, FE + sourceFile));
    fs.unlinkSync(path.join(root, KIT + logFile));
    assert.match(checkEvidence(root).issues.join('\n'), /sample\.ts/);
    assert.match(checkEvidence(root).issues.join('\n'), /check\.log/);
    receipt.sourceFiles = [null];
    registerMalformed();
    assert.match(checkEvidence(root).issues.join('\n'), /sourceFiles/);

    function registerMalformed() {
        const ledger = JSON.parse(fs.readFileSync(path.join(root, ledgerFile), 'utf8'));
        ledger.tasks.FE001.steps.S01.evidence.sha256 = put(KIT + receiptFile, receipt);
        put(ledgerFile, ledger);
    }
});

test('includes the declared S17 log path in checksum diagnostics', t => {
    const { root, put } = fixture(t);
    const uiLog = FE + 'evidence/current-ui-output.log';
    const manifest = JSON.parse(fs.readFileSync(path.join(root, uiManifest), 'utf8'));
    manifest.checks[0].log = { path: uiLog, sha256: put(uiLog, 'original output') };
    put(uiManifest, manifest);
    put(uiLog, 'edited output');
    const issue = checkEvidence(root).issues.find(entry => entry.includes(uiManifest));
    assert.ok(issue?.includes(uiLog), issue);
});

test('rejects a different valid UI step at the active S17 path', t => {
    const { root, put } = fixture(t);
    const manifest = JSON.parse(fs.readFileSync(path.join(root, uiManifest), 'utf8'));
    put(uiManifest, { ...manifest, step: 'S18' });
    assert.match(checkEvidence(root).issues.join('\n'), /S17-current-evidence\.json.*S17/);
});

test('reports a STALE receipt and still checks its registered inputs', t => {
    const { root, put, ledger } = fixture(t);
    ledger.tasks.FE001.steps.S01.status = 'STALE';
    put(ledgerFile, ledger);
    put(KIT + logFile, 'changed after invalidation');
    const { checked, issues } = checkEvidence(root);
    assert.equal(checked, 2);
    assert.match(issues.join('\n'), /FE001\.S01.*STALE/);
    assert.match(issues.join('\n'), /check\.log.*SHA-256/);
});

test('allows NOT_STARTED without evidence and rejects missing planned steps', t => {
    const { root, put, ledger } = fixture(t);
    ledger.tasks.FE001.steps = { S01: { status: 'NOT_STARTED' } };
    put(ledgerFile, ledger);
    assert.deepEqual(checkEvidence(root), { checked: 1, issues: [] });
    ledger.tasks.FE001.steps = { S02: { status: 'NOT_STARTED' } };
    put(ledgerFile, ledger);
    const report = checkEvidence(root).issues.join('\n');
    assert.match(report, /FE001\.S01/);
    assert.match(report, /FE001\.S02/);
    ledger.tasks = { FE999: { steps: { S01: { status: 'NOT_STARTED' } } } };
    put(ledgerFile, ledger);
    assert.match(checkEvidence(root).issues.join('\n'), /FE001/);
    assert.match(checkEvidence(root).issues.join('\n'), /FE999/);
});

test('reports an invalid source snapshot and a changed active plan', t => {
    const { root, put, receipt, ledger } = fixture(t);
    ledger.tasks.FE001.steps.S01.evidence.sha256 = put(KIT + receiptFile, {
        ...receipt, sourceSnapshotSha256: sha('incorrect snapshot'),
    });
    put(ledgerFile, ledger);
    put(planFile, { planId: 'test', tasks: [{ id: 'FE001', implementationSteps: [{ id: 'S01' }] }], altered: true });
    const report = checkEvidence(root).issues.join('\n');
    assert.match(report, /sourceSnapshotSha256/);
    assert.match(report, /frontend-plan\.json/);
});

test('accepts only the exact carried FEPLAN-004 planning fingerprint on a pinned receipt', t => {
    const { root, put, receipt, ledger, register } = fixture(t);
    const guide = 'execution/FRONTEND_PLAN_GUIDE.md';
    const before = sha('old guide');
    const after = put(KIT + guide, 'approved guide');
    receipt.sourceFiles.push({ path: KIT + guide, sha256: before });
    ledger.migrations = [{
        id: 'FEPLAN-004',
        path: migrationFile,
        toPlanSha256: ledger.planSha256,
        sha256: put(KIT + migrationFile, {
            id: 'FEPLAN-004', toPlanSha256: ledger.planSha256, planningFingerprints: { [guide]: { before, after } },
        }),
    }];
    register();
    assert.deepEqual(checkEvidence(root), { checked: 2, issues: [] });
    put(KIT + receiptFile, { ...receipt, observed: 'tampered receipt' });
    const unpinned = checkEvidence(root).issues.join('\n');
    assert.ok(unpinned.includes(guide), unpinned);
    register();
    put(KIT + migrationFile, { planningFingerprints: { [guide]: { before, after } }, altered: true });
    const migrated = checkEvidence(root).issues.join('\n');
    assert.ok(migrated.includes(migrationFile), migrated);
    assert.ok(migrated.includes(guide), migrated);
});

function apiAlignmentFixture(t) {
    const { root, put, receipt, ledger, register } = fixture(t);
    const plan = 'execution/frontend-plan.json';
    const guide = 'execution/FRONTEND_PLAN_GUIDE.md';
    const tracker = 'scripts/progress.mjs';
    const newRecord = 'execution/frontend-plan-migrations/FEPLAN-005.json';
    const oldPlan = JSON.parse(fs.readFileSync(path.join(root, planFile), 'utf8'));
    const transitions = {};
    const previous = {};
    for (const [file, input, output] of [
        [plan, { ...oldPlan, sourceApiVersion: '2.0.0' }, { ...oldPlan, sourceApiVersion: '2.6.1' }],
        [guide, 'API2.0.0', 'API2.6.1'],
        [tracker, 'original tracker', 'updated tracker'],
    ]) {
        const before = put(KIT + file, input);
        previous[file] = { before: sha('legacy ' + file), after: before };
        transitions[file] = { before, after: put(KIT + file, output) };
    }
    const openApiSha256 = put(KIT + 'contracts/openapi.json', { info: { version: '2.6.1' } });
    put(KIT + 'release.json', { versions: { api: '2.6.1' } });
    function apply(id, file, planningFingerprints, extra = {}) {
        const { before: fromPlanSha256, after: toPlanSha256 } = planningFingerprints[plan];
        const record = { id, fromPlanSha256, toPlanSha256, planningFingerprints, ...extra };
        ledger.migrations.push({ id, path: file, fromPlanSha256, toPlanSha256, sha256: put(KIT + file, record) });
        ledger.planSha256 = toPlanSha256;
        return record;
    }
    apply('FEPLAN-004', migrationFile, previous);
    const record = apply('FEPLAN-005', newRecord, transitions, {
        validatorSha256: put(KIT + 'scripts/planning-fingerprints.mjs', 'validator'),
        openApiSha256,
        changes: [{ type: 'source_api_version', from: '2.0.0', to: '2.6.1' }],
    });
    receipt.sourceFiles.push({ path: planFile, sha256: previous[plan].before },
        { path: KIT + guide, sha256: transitions[guide].before });
    register();
    return { root, put, receipt, ledger, register, guide, newRecord, transitions, record };
}

test('FEPLAN-005 checks the original plan and guide even when replacement hashes are supplied', t => {
    const { root, put, ledger, guide, transitions, record } = apiAlignmentFixture(t);
    ledger.migrations.pop();
    ledger.planSha256 = record.fromPlanSha256;
    const read = file => fs.readFileSync(path.join(root, KIT, file));
    const pending = () => planningCarry(ledger, read, record);
    assert.doesNotThrow(pending);
    for (const file of ['scripts/planning-fingerprints.mjs', 'scripts/progress.mjs', guide]) {
        const original = read(file).toString();
        put(KIT + file, original + ' ');
        assert.throws(pending, /fingerprint mismatch/);
        put(KIT + file, original);
    }
    const plan = 'execution/frontend-plan.json';
    const approved = JSON.parse(read(plan));
    record.toPlanSha256 = transitions[plan].after = put(planFile, { ...approved, changed: true });
    assert.throws(pending, /outside sourceApiVersion/);
    record.toPlanSha256 = transitions[plan].after = put(planFile, approved);
    transitions[guide].after = put(KIT + guide, 'API2.6.1 unrelated edit');
    assert.throws(pending, /FRONTEND_PLAN_GUIDE/);
    transitions[guide].after = put(KIT + guide, 'API2.6.1');
    put(KIT + 'release.json', { versions: { api: '2.6.2' } });
    assert.throws(pending, /release API version/);
    put(KIT + 'release.json', { versions: { api: '2.6.1' } });
    put(KIT + 'contracts/openapi.json', { info: { version: '2.6.1' }, changed: true });
    assert.throws(pending, /OpenAPI fingerprint/);
});

test('FEPLAN-005 allows revalidated inputs while other sources still use their pinned snapshots', t => {
    const { root, put, receipt, register, guide } = apiAlignmentFixture(t);
    const tracker = 'scripts/progress.mjs';
    const helper = 'scripts/planning-fingerprints.mjs';
    receipt.sourceFiles.push({ path: KIT + tracker, sha256: sha('original tracker') },
        { path: KIT + helper, sha256: sha('validator') });
    register();
    assert.deepEqual(checkEvidence(root).issues, []);
    for (const file of [guide, tracker, helper]) {
        const hash = put(KIT + file, 'later edit');
        const issues = checkEvidence(root).issues;
        assert.equal(issues.length, 1, issues.join('\n'));
        assert.ok(issues[0].includes(file));
        receipt.sourceFiles.find(source => source.path === KIT + file).sha256 = hash;
        register();
        assert.deepEqual(checkEvidence(root).issues, []);
    }
});

test('FEPLAN-005 requires an unbroken chain from either pinned planning snapshot', t => {
    const { root, put, receipt, ledger, register, guide, newRecord, transitions, record } = apiAlignmentFixture(t);
    assert.deepEqual(checkEvidence(root), { checked: 2, issues: [] });
    put(KIT + 'contracts/openapi.json', { info: { version: '2.6.1' }, future: true });
    assert.deepEqual(checkEvidence(root), { checked: 2, issues: [] });
    put(KIT + receiptFile, { ...receipt, observed: 'edited' });
    assert.match(checkEvidence(root).issues.join('\n'), /sourceFiles botsales-kit\/execution\/frontend-plan/);
    register();
    put(KIT + guide, 'unrelated change');
    assert.match(checkEvidence(root).issues.join('\n'), /FRONTEND_PLAN_GUIDE/);
    transitions[guide].after = put(KIT + guide, 'API2.6.1 unrelated change');
    ledger.migrations[1].sha256 = put(KIT + newRecord, record);
    register();
    assert.match(checkEvidence(root).issues.join('\n'), /FRONTEND_PLAN_GUIDE/);
    transitions[guide].after = put(KIT + guide, 'API2.6.1');
    put(KIT + newRecord, { ...record, altered: true });
    assert.match(checkEvidence(root).issues.join('\n'), /FEPLAN-005/);
    transitions[guide].before = sha('broken link');
    ledger.migrations[1].sha256 = put(KIT + newRecord, record);
    register();
    assert.match(checkEvidence(root).issues.join('\n'), /FRONTEND_PLAN_GUIDE/);
});

test('rejects traversal and a symlink outside the appropriate workspace', t => {
    const { root, put, receipt, register } = fixture(t);
    const external = 'outside/data.ts';
    const hash = put(external, 'fixture outside frontend');
    fs.symlinkSync(path.join(root, 'outside'), path.join(root, FE + 'alias'), 'junction');
    receipt.sourceFiles.push({ path: '../outside/data.ts', sha256: hash });
    receipt.sourceFiles.push({ path: 'alias/data.ts', sha256: hash });
    register();
    const report = checkEvidence(root).issues.join('\n');
    assert.ok(report.includes('../outside/data.ts'), report);
    assert.ok(report.includes('alias/data.ts'), report);
});
