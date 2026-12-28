import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { collectedTests, independentTestFiles, partitionBrowserTests, partitionTests, requireExactTests, testList } from '../scripts/ci-partitions.mjs';
import { frontendTestOutput } from '../scripts/test-output.mjs';

const row = (id, file, title = id) => ({ id, file, title, key: `${file} › ${title}` });
const timing = { files: { 'slow.spec.ts': 90, 'medium.spec.ts': 60 }, tests: {} };

test('every test-level partition owner explicitly declares parallel mode and is split by case', () => {
    const tests = independentTestFiles.flatMap((file, i) => [row(`a${i}`, file), row(`b${i}`, file)]);
    const plan = partitionTests(tests, { files: {}, tests: {} });
    requireExactTests(tests, plan.flatMap(p => p.tests));
    assert.equal(plan.flatMap(p => p.groups).length, tests.length);
    for (const file of independentTestFiles) {
        const source = fs.readFileSync(new URL(file, new URL('./', import.meta.url)), 'utf8');
        assert.match(source, /test\.describe\.configure\(\{\s*mode:\s*'parallel'\s*\}\)/, file);
        assert.match(source, /test\.beforeAll\(/, 'queue estimate requires the current all-hooks owner: ' + file);
    }
});

test('duration partitions cover every discovered test once, keeping ordinary files together', () => {
    const tests = [row('a', 'slow.spec.ts'), row('b', 'slow.spec.ts'), row('c', 'medium.spec.ts'),
        row('d', 'new.spec.ts'), row('e', 'states/route-role-state-composition.spec.ts'),
        row('f', 'states/route-role-state-composition.spec.ts'),
        row('g', 'states/route-role-ready-composition.spec.ts'),
        row('h', 'states/route-role-ready-composition.spec.ts')];
    const plan = partitionTests(tests, timing);
    requireExactTests(tests, plan.flatMap(p => p.tests));
    assert.equal(plan.flatMap(p => p.tests).length, new Set(plan.flatMap(p => p.tests.map(t => t.id))).size);
    assert.ok(plan.some(p => p.tests.some(t => t.id === 'a') && p.tests.some(t => t.id === 'b')));
    assert.ok(plan.some(p => p.tests.some(t => t.id === 'd')), 'new specs are included without timing metadata');
    const readyGroups = plan.flatMap(p => p.groups).filter(g => g.tests[0].file === 'states/route-role-ready-composition.spec.ts');
    assert.equal(readyGroups.length, 2, 'fresh-context ready walks can be selected independently');
    assert.ok(readyGroups.every(g => g.tests.length === 1));
    const membership = partitions => partitions.map(p => p.tests.map(t => t.id).sort());
    assert.deepEqual(membership(plan), membership(partitionTests(tests.slice().reverse(), timing)),
        'discovery order must not affect partition membership');
    assert.match(testList(plan[0], 'firefox'), /\[firefox\] › slow.spec.ts/);
});

test('missing, duplicate, skipped and retried results cannot masquerade as complete coverage', () => {
    const expected = [row('a', 'a.spec.ts'), row('b', 'b.spec.ts')];
    assert.throws(() => requireExactTests(expected, expected.slice(1)), /differ/);
    assert.throws(() => requireExactTests(expected, [expected[0], expected[0]]), /differ/);
    const passed = expected.map(t => ({ ...t, test: { expectedStatus: 'passed', results: [{ status: 'passed' }] } }));
    requireExactTests(expected, passed, true);
    for (const status of ['skipped', 'failed', 'timedOut', 'interrupted']) {
        const changed = structuredClone(passed); changed[0].test.results[0].status = status;
        assert.throws(() => requireExactTests(expected, changed, true), /must pass once/);
    }
    passed[0].test.results.push({ status: 'passed' });
    assert.throws(() => requireExactTests(expected, passed, true), /must pass once/);
});

test('the serial built-demo wall budget follows the native worker queue without dropping coverage', () => {
    const tests = ['a', 'b', 'c', 'd', 'e', 'f'].map(id => row(id, id + '.spec.ts'));
    const measured = { files: Object.fromEntries(tests.map(t => [t.file, 20])), tests: {} };
    const original = partitionTests(tests, measured);
    const reserved = partitionTests(tests, { ...measured, builtDemoSeconds: 15 });
    requireExactTests(tests, reserved.flatMap(p => p.tests));
    assert.equal(original[0].tests.length, 2);
    assert.equal(original[0].estimatedWallSeconds, 20);
    assert.equal(reserved[0].estimatedWallSeconds, 35);
    assert.equal(Math.max(...reserved.map(p => p.estimatedWallSeconds)), 35);
});

test('invalid built-demo measurements fail closed instead of changing the selected coverage', () => {
    for (const builtDemoSeconds of [-1, Infinity, NaN, '10', false])
        assert.throws(() => partitionTests([row('a', 'x')], { files: { x: 1 }, tests: {}, builtDemoSeconds }, 1), /Invalid built-demo timing/);
});

test('a separate built-demo owner removes the native reserve without editing historical measurements or losing IDs', () => {
    const tests = Array.from({ length: 12 }, (_, i) => row(String(i), i + '.spec.ts'));
    const measured = { files: Object.fromEntries(tests.map(t => [t.file, 20])), tests: {}, builtDemoSeconds: 138 };
    const before = structuredClone(measured);
    const separate = partitionTests(tests, measured, 3, 2, false);
    const withoutMeasurement = partitionTests(tests, { ...measured, builtDemoSeconds: 0 }, 3, 2);
    assert.deepEqual(separate, withoutMeasurement);
    assert.deepEqual(measured, before);
    requireExactTests(tests, separate.flatMap(p => p.tests));
    assert.ok(separate.every(p => p.seconds === p.groups.reduce((sum, g) => sum + g.seconds, 0)));
});

test('the first shard can finish early without inflating timing or breaking file ownership', () => {
    const files = Array.from({ length: 147 }, (_, i) => [i + '.spec.ts', 20]);
    const tests = files.flatMap(([file]) => [row(file + '-a', file), row(file + '-b', file)]);
    const measured = { files: Object.fromEntries(files), tests: {}, builtDemoSeconds: 138 };
    const plan = partitionTests(tests, measured, 9, 3, false, 6);
    assert.equal(plan[0].estimatedWallSeconds, 20);
    assert.equal(plan[0].seconds, 60);
    assert.ok(plan.slice(1).every(p => p.estimatedWallSeconds === 120));
    assert.equal(plan.flatMap(p => p.groups).length, files.length);
    requireExactTests(tests, plan.flatMap(p => p.tests));
    assert.deepEqual(plan, partitionTests(tests, measured, 9, 3, false, 6));
    const timings = { projects: { chromium: measured, firefox: measured } };
    assert.deepEqual(partitionBrowserTests(tests, timings, 'chromium', 3), plan);
    for (const workers of [1, 2, 3, 4]) {
        const expected = partitionTests(tests, measured, 9, workers, false);
        assert.deepEqual(partitionBrowserTests(tests, timings, 'firefox', workers), expected);
        if (workers !== 3) assert.deepEqual(partitionBrowserTests(tests, timings, 'chromium', workers), expected);
    }
    for (const factor of [0, -1, 1.2, NaN, Infinity, '6', null])
        assert.throws(() => partitionTests(tests, measured, 9, 3, false, factor), /Invalid first shard factor/);
});

test('invalid demo ownership and invalid historical timing remain errors for separate jobs', () => {
    for (const reserve of [null, 0, 1, 'false', {}])
        assert.throws(() => partitionTests([row('a', 'x')], timing, 1, 2, reserve), /Invalid built-demo ownership/);
    assert.throws(() => partitionTests([row('a', 'x')], { ...timing, builtDemoSeconds: -1 }, 1, 2, false), /Invalid built-demo timing/);
});

test('four-worker scheduling reserves the serial demo wall time without losing native cases', () => {
    const tests = Array.from({ length: 12 }, (_, i) => row(String(i), i + '.spec.ts'));
    const measured = { files: Object.fromEntries(tests.map(t => [t.file, 20])), tests: {}, builtDemoSeconds: 15 };
    const two = partitionTests(tests, measured, 3, 2);
    const four = partitionTests(tests, measured, 3, 4);
    requireExactTests(tests, four.flatMap(p => p.tests));
    assert.equal(two[0].estimatedWallSeconds, 55);
    assert.equal(four[0].estimatedWallSeconds, 35);
    for (const [workers, plan] of [[2, two], [4, four]]) {
        assert.equal(plan[0].seconds - plan[0].groups.reduce((sum, g) => sum + g.seconds, 0), 15 * workers);
        assert.ok(plan.every(p => p.tests.length > 0));
    }
    for (const workers of [0, 5, -1, 1.5, NaN, Infinity, '4'])
        assert.throws(() => partitionTests(tests, measured, 3, workers), /Invalid worker count/);
});

test('an ordinary file stays one worker group even when its summed duration could fill two workers', () => {
    const tests = [row('a', 'one.spec.ts'), row('b', 'one.spec.ts')];
    const [partition] = partitionTests(tests, { files: { 'one.spec.ts': 200 }, tests: {} }, 1, 2);
    assert.equal(partition.estimatedWallSeconds, 200);
    requireExactTests(tests, partition.tests);
});

test('parallel hook chunks retain native discovery order after longest-first selection', () => {
    const file = independentTestFiles[0];
    const tests = ['a', 'c', 'b', 'd'].map((id, order) => ({ ...row(id, file), order }));
    const measured = { files: {}, tests: Object.fromEntries(tests.map(t => [t.key, ['a', 'b'].includes(t.id) ? 100 : 1])) };
    for (const inventory of [tests, tests.slice().reverse()]) {
        const [partition] = partitionTests(inventory, measured, 1, 2);
        assert.equal(partition.estimatedWallSeconds, 101, 'native chunks are a/c and b/d, rather than longest-first a/b and c/d');
        requireExactTests(tests, partition.tests);
    }
});

test('native file-order tails are modeled instead of dividing total duration by worker count', () => {
    const tests = ['a', 'b', 'c', 'd'].map(id => row(id, id + '.spec.ts'));
    const measured = { files: { 'a.spec.ts': 50, 'b.spec.ts': 50, 'c.spec.ts': 1, 'd.spec.ts': 90 }, tests: {} };
    const [partition] = partitionTests(tests, measured, 1, 2);
    assert.equal(partition.seconds, 191);
    assert.equal(partition.estimatedWallSeconds, 140, 'the last 90s file starts on a worker at 50s');
    requireExactTests(tests, partition.tests);
});

test('discovery errors, wrong projects, duplicate IDs and empty inventories fail closed', () => {
    for (const report of [{ errors: [{}], suites: [] }, { suites: [] }])
        assert.throws(() => collectedTests(report, 'chromium'));
    const spec = { id: 'a', file: 'x.spec.ts', title: 'x', tests: [{ projectName: 'firefox' }] };
    assert.throws(() => collectedTests({ suites: [{ specs: [spec] }] }, 'chromium'), /project/);
    assert.throws(() => collectedTests({ suites: [{ specs: [spec, spec] }] }, 'firefox'), /duplicate/);
    assert.throws(() => partitionTests([row('a', 'x')], timing, 3), /count/);
    assert.throws(() => partitionTests([row('a', 'x')], { files: { x: -1 }, tests: {} }, 1), /timing/);
});

test('multi-project discovery keeps both built engines and rejects any unlisted project', () => {
    const spec = (id, projectName) => ({ id, file: 'built-demo-regression.spec.ts', title: id, tests: [{ projectName }] });
    const report = { suites: [{ specs: [spec('a', 'chromium-built-demo'), spec('b', 'firefox-built-demo')] }] };
    const projects = ['chromium-built-demo', 'firefox-built-demo'];
    assert.deepEqual(collectedTests(report, projects).map(t => t.id), ['a', 'b']);
    assert.throws(() => collectedTests(report, projects.slice(0, 1)), /Unexpected project/);
    assert.throws(() => collectedTests({ suites: [{ specs: [...report.suites[0].specs, spec('c', 'unexpected')] }] }, projects), /Unexpected project/);
    assert.throws(() => collectedTests({ suites: [{ specs: [spec('a', projects[0]), spec('a', projects[1])] }] }, projects), /duplicate/);
});

test('real Playwright selectors cover the current Chrome/Firefox inventories exactly once', { timeout: 60_000 }, async ({ signal }) => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const outputRoot = frontendTestOutput(root);
    fs.mkdirSync(outputRoot, { recursive: true });
    const output = fs.mkdtempSync(path.join(outputRoot, 'ci-discovery-'));
    const timings = JSON.parse(fs.readFileSync(new URL('../scripts/ci-timings.json', import.meta.url), 'utf8'));
    const run = promisify(execFile);
    async function collect(project, extra = []) {
        const { stdout } = await run(process.execPath, [path.join(root, 'node_modules/@playwright/test/cli.js'),
            'test', `--project=${project}`, '--list', '--reporter=json', ...extra],
        { cwd: root, encoding: 'utf8', windowsHide: true, signal, maxBuffer: 32 * 1024 * 1024 });
        return collectedTests(JSON.parse(stdout), project);
    }
    try {
        const results = await Promise.allSettled(['chromium', 'firefox'].map(async project => {
            const inventory = await collect(project);
            const partitions = partitionBrowserTests(inventory, timings, project, 3);
            const executed = [];
            for (const [index, partition] of partitions.entries()) {
                const list = path.join(output, `${project}-${index}.txt`);
                fs.writeFileSync(list, testList(partition, project));
                const selected = await collect(project, ['--test-list', list]);
                requireExactTests(partition.tests, selected);
                executed.push(...selected);
            }
            requireExactTests(inventory, executed);
            console.log(`${project}: ${inventory.length}/${executed.length} tests, partitions ${partitions.map(p => p.tests.length).join('/')}`);
        }));
        const errors = results.filter(result => result.status === 'rejected').map(result => result.reason);
        if (errors.length) throw new AggregateError(errors, 'Playwright selector checks failed.');
    } finally {
        fs.rmSync(output, { recursive: true });
    }
});
