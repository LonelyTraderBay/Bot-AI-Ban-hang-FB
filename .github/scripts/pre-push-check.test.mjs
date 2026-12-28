import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildPlan, classifyPath, collectChanges, createFrontendRunner, parseArguments, runChecks } from './pre-push-check.mjs';

const cliPath = fileURLToPath(new URL('./pre-push-check.mjs', import.meta.url));
const frontend = 'BotSalesAI_Frontend';
const routeManifest = 'botsales-kit/contracts/route-manifest.json';
const routeMatrix = frontend + '/docs/route-implementation.json';
const routeSpec = frontend + '/tests/frontend.spec.ts';
const sourceDir = frontend + '/apps/web/src/';
const selection = (...files) => buildPlan({
    mergeBase: 'a'.repeat(40),
    head: 'b'.repeat(40),
    changes: files.map(file => ({ file, category: classifyPath(file) })),
}).map(check => check.id);

test('documentation and historical evidence do not select application tests', () => {
    const checks = selection(
        'README.md', '.github/CI_POLICY.md', 'BotSalesAI_Backend/docs/runbook.md',
        'BotSalesAI_Frontend/evidence/clean-install/apps/web/src/main.tsx',
        'botsales-kit/execution/frontend-evidence/FE001/S01.json',
    );
    assert.deepEqual(checks, ['git:committed', 'git:staged', 'git:unstaged', 'repository:hygiene', 'evidence:checksum']);
    assert.equal(classifyPath('BotSalesAI_Frontend/evidence/clean-install/apps/web/src/main.tsx'), 'Bằng chứng');
});

test('dependency changes audit only the owning workspace using its CI threshold', () => {
    for (const [workspace, id, args] of [
        ['BotSalesAI_Frontend', 'frontend:audit', ['audit', '--audit-level=low']],
        ['BotSalesAI_Backend', 'backend:audit', ['audit', '--include=dev', '--audit-level=high']],
    ]) {
        const files = ['package.json', 'apps/web/package.json', 'package-lock.json', 'npm-shrinkwrap.json', '.npmrc'];
        for (const paths of [...files.map(file => [file]), files]) {
            const changes = paths.map(name => workspace + '/' + name).map(file => ({ file, category: classifyPath(file) }));
            const audits = buildPlan({ changes }).filter(check => check.id.endsWith(':audit'));
            assert.equal(audits.length, 1);
            assert.equal(audits[0].id, id);
            assert.equal(audits[0].tool, 'npm');
            assert.equal(audits[0].cwd, workspace);
            assert.deepEqual(audits[0].args, args);
            assert.deepEqual(runChecks(audits, () => false, () => {}).failed, [id]);
        }
        for (const dir of ['evidence/snapshot', 'docs/example']) {
            assert.deepEqual(selection(...files.map(name => workspace + '/' + dir + '/' + name)), selection());
        }
    }
    const both = selection('BotSalesAI_Frontend/package.json', 'BotSalesAI_Backend/apps/api/package.json');
    assert.deepEqual(both.filter(id => id.endsWith(':audit')), ['frontend:audit', 'backend:audit']);
    assert(!selection('BotSalesAI_Frontend/package.json.bak', 'BotSalesAI_Backend/api.ts').some(id => id.endsWith(':audit')));
});

test('backend apps named docs or evidence are live workspaces', () => {
    for (const app of ['docs', 'evidence']) {
        const root = 'BotSalesAI_Backend/apps/' + app;
        const checks = selection(root + '/package.json');
        assert(checks.includes('backend:audit'), app);
        assert(checks.includes('backend:verify'), app);
        assert(selection(root + '/src/index.ts').includes('backend:verify'), app);
    }
});

test('app, contract, Kit and workflow changes select their owners once', () => {
    const checks = selection(
        'BotSalesAI_Frontend/apps/web/src/main.tsx',
        'BotSalesAI_Backend/apps/api/src/app.module.ts',
        'botsales-kit/contracts/openapi.json',
        'botsales-kit/execution/frontend-plan.json',
        '.github/workflows/frontend.yml',
    );
    for (const id of ['frontend:verify', 'frontend:generate:check', 'frontend:lint', 'frontend:typecheck', 'frontend:test',
        'backend:verify', 'kit:plan', 'repository:tests']) {
        assert.equal(checks.filter(check => check === id).length, 1, id);
    }
    assert.equal(checks.filter(check => check === 'frontend:playwright').length, 1);
});

test('backend source, shared contracts and workflow select exactly one full backend verify', () => {
    const files = ['BotSalesAI_Backend/apps/worker/src/index.ts', 'botsales-kit/contracts/openapi.json',
        'botsales-kit/fixtures/sample.json', '.github/workflows/backend.yml'];
    for (const paths of [...files.map(file => [file]), files]) {
        const changes = paths.map(file => ({ file, category: classifyPath(file) }));
        const checks = buildPlan({ changes }).filter(check => check.cwd === 'BotSalesAI_Backend');
        assert.deepEqual(checks.map(check => check.id), ['backend:verify']);
        assert.equal(checks[0].tool, 'npm');
        assert.deepEqual(checks[0].args, ['run', 'verify']);
    }
});

test('shared contracts and UI design select checks even with untouched consumers', () => {
    const shared = selection('botsales-kit/contracts/openapi.json');
    assert(shared.includes('frontend:generate:check'));
    assert(shared.includes('backend:verify'));
    assert(shared.includes('frontend:verify'));
    const design = selection('botsales-kit/design/tokens.json');
    assert(design.includes('frontend:generate:check'));
    assert(design.includes('frontend:verify'));
    assert(!design.includes('backend:verify'));
});

test('Playwright selects only live specs, safely escapes paths and preserves the built-demo config', () => {
    const files = ['BotSalesAI_Frontend/tests/a[old].spec.ts', 'BotSalesAI_Frontend/tests/a\\d+.spec.ts',
        'BotSalesAI_Frontend/tests/deleted.spec.ts', 'BotSalesAI_Frontend/tests/built-demo-regression.spec.ts'];
    const checks = buildPlan({
        mergeBase: 'a'.repeat(40),
        head: 'b'.repeat(40),
        changes: files.map(file => ({ file, category: classifyPath(file) })),
    }, { fileExists: file => !file.includes('deleted') });
    const normal = checks.find(check => check.id === 'frontend:playwright');
    assert(normal.args.some(arg => new RegExp(arg).test('/workspace/tests/a[old].spec.ts')));
    const filters = normal.args.filter(arg => arg.endsWith('$')).map(arg => new RegExp(arg));
    assert(filters.some(pattern => pattern.test('C:\\workspace\\tests\\a[old].spec.ts')));
    assert(filters.some(pattern => pattern.test('/workspace/tests/a\\d+.spec.ts')));
    assert(!filters.some(pattern => pattern.test('/workspace/tests/a1+.spec.ts')));
    assert(!normal.args.some(arg => arg.includes('deleted')));
    assert.deepEqual(normal.requires, ['frontend:build:demo']);
    const built = checks.find(check => check.id === 'frontend:playwright:built-demo');
    assert(built.args.includes('playwright.built-demo.config.ts'));
});

test('inventory changes select the R16 spec once alongside any changed specs for both browsers', () => {
    const source = 'BotSalesAI_Frontend/apps/web/src/modules/inventory/index.tsx';
    const r16 = 'BotSalesAI_Frontend/tests/ui-remaining-tables.spec.ts';
    const other = 'BotSalesAI_Frontend/tests/other.spec.ts';
    for (const files of [[source], [source, other], [source, r16, other]]) {
        const checks = buildPlan({
            changes: files.map(file => ({ file, category: classifyPath(file) })),
        });
        const normal = checks.filter(check => check.id === 'frontend:playwright');
        assert.equal(normal.length, 1);
        assert.deepEqual(normal[0].requires, ['frontend:build:demo']);
        const args = normal[0].args;
        assert(!args.some(arg => arg.startsWith('--project') || arg === '--list'));
        const filters = args.filter(arg => arg.endsWith('$')).map(arg => new RegExp(arg));
        assert.equal(filters.filter(pattern => pattern.test(r16)).length, 1);
        assert.equal(filters.filter(pattern => pattern.test(other)).length, files.includes(other) ? 1 : 0);
    }
    assert(selection(source.replace('index.tsx', 'helper.ts')).includes('frontend:playwright'));
});

test('inventory changes fail planning if the required R16 spec is missing', () => {
    const file = 'BotSalesAI_Frontend/apps/web/src/modules/inventory/index.tsx';
    const changes = [{ file, category: classifyPath(file) }];
    const fileExists = candidate => candidate !== 'BotSalesAI_Frontend/tests/ui-remaining-tables.spec.ts';
    assert.throws(() => buildPlan({ changes }, { fileExists }), /ui-remaining-tables\.spec\.ts/);
});

function browserPlan(files, options) {
    const changes = files.map(file => ({ file, category: classifyPath(file) }));
    const checks = buildPlan({ changes }, options);
    const browser = checks.filter(check => check.id === 'frontend:playwright');
    assert.equal(browser.length, 1, files.join(', '));
    const [{ args, requires }] = browser;
    assert.deepEqual(requires, ['frontend:build:demo']);
    assert.equal(checks.filter(check => check.id === 'frontend:build:demo').length, 1);
    assert(!args.some(arg => arg.startsWith('--project') || arg === '--list'));
    const filters = args.filter(arg => arg.endsWith('$')).map(arg => new RegExp(arg));
    assert(filters.length > 0, 'never run the entire suite');
    assert.equal(new Set(filters.map(String)).size, filters.length);
    const selects = file => filters.some(pattern => pattern.test('/checkout/' + file));
    return { args, filters, selects };
}

test('every canonical route and every web source file selects its live browser spec without npm', () => {
    const atRoot = file => new URL('../../' + file, import.meta.url);
    const { routes } = JSON.parse(readFileSync(atRoot(routeManifest)));
    const owners = JSON.parse(readFileSync(atRoot(routeMatrix)));
    const files = readdirSync(atRoot(sourceDir), { recursive: true })
        .filter(file => /\.tsx?$/.test(file)).map(file => sourceDir + file.replaceAll(path.sep, '/'));
    assert(files.length > 0);
    assert(routes.length >= 67);
    assert.deepEqual(owners.map(o => o.routeId).sort(), routes.map(r => r.id).sort());
    const plans = new Map(files.map(file => [file, browserPlan([file], { fileExists: p => existsSync(atRoot(p)) })]));
    const modules = new Set(routes.map(route => route.module));
    for (const [file, plan] of plans) {
        const module = file.match(/\/src\/modules\/([^/]+)\//)?.[1];
        const layout = module === 'inbox' ? 'ui-inbox-parity'
            : module === 'reports' ? 'ui028-w25-reports-layout' : 'ui-' + module + '-layout';
        assert(plan.selects(modules.has(module) ? frontend + '/tests/' + layout + '.spec.ts' : routeSpec), file);
    }
    const walk = readFileSync(atRoot(routeSpec), 'utf8');
    const { args } = browserPlan([routeMatrix]);
    for (const { id, path: url, module } of routes) {
        const owner = owners.find(item => item.routeId === id);
        assert.equal(owner.route, url, id);
        assert(owner.source.startsWith('apps/web/src/modules/' + module + '/'), id);
        const plan = plans.get(frontend + '/' + owner.source);
        assert(plan, id + ' ' + owner.source);
        assert(readFileSync(atRoot(frontend + '/' + owner.source), 'utf8').includes('function ' + owner.component + '('), id);
        assert.equal(frontend + '/' + owner.routeEvidence.testFile, routeSpec);
        assert(walk.includes(owner.routeEvidence.testTitle) && args.includes(owner.routeEvidence.testTitle), id);
    }
});

test('later routes also select targeted scenarios beyond the original module layouts', () => {
    for (const [source, spec] of [
        ['inventory/warehouses', 'ui-master-resources'], ['finance/accounts', 'ui-master-resources'],
        ['finance/management', 'ui-finance-management'], ['workspace/index', 'ui-consent-management'],
        ['fulfillment/shipping-policy', 'pilot-shipping-exceptions'], ['operations/exceptions', 'pilot-shipping-exceptions'],
        ['catalog/promotions', 'p1-commerce-inventory'], ['finance/payment-reviews', 'p1-commerce-inventory'],
        ['inventory/stocktakes', 'p1-commerce-inventory'], ['inventory/stock-transfers', 'p1-commerce-inventory'],
    ]) {
        const { selects } = browserPlan([sourceDir + 'modules/' + source + '.tsx']);
        assert(selects(frontend + '/tests/' + spec + '.spec.ts'), source);
    }
});

test('shared UI and new modules walk canonical routes without narrowing changed specs', () => {
    const shared = sourceDir + 'shared/ui/Button.tsx';
    for (const file of [shared, sourceDir + 'modules/new/page.tsx', sourceDir + 'app/tokens.css',
        frontend + '/packages/design-tokens/src/index.ts', routeMatrix, routeManifest]) {
        const { args, filters, selects } = browserPlan([file]);
        assert.equal(filters.length, 1, file);
        assert(selects(routeSpec), file);
        assert(args.includes('--grep') && args.some(arg => arg.includes('all canonical routes render')), file);
    }
    for (const file of [routeSpec, frontend + '/tests/a[1].spec.ts', sourceDir + 'modules/orders/returns.tsx']) {
        const { args, selects } = browserPlan([shared, file]);
        assert(selects(routeSpec));
        assert(!args.includes('--grep'));
        if (file.endsWith('.spec.ts')) assert(selects(file));
    }
    for (const file of [sourceDir + 'shared/ui/README.md', frontend + '/docs/archive/apps/web/src/example.tsx',
        frontend + '/archive/apps/web/src/example.tsx',
        frontend + '/evidence/snapshot/apps/web/src/example.tsx', frontend + '/tests/deleted.spec.ts']) {
        const changes = [{ file, category: classifyPath(file) }];
        assert(!buildPlan({ changes }, { fileExists: () => false }).some(c => c.id === 'frontend:playwright'));
    }
});

test('deleted and renamed module sources still select both modules and reject missing required specs', () => {
    const files = [sourceDir + 'modules/finance/old.tsx', sourceDir + 'modules/orders/new.tsx'];
    const { selects, filters } = browserPlan(files, { fileExists: file => !files.includes(file) });
    assert.equal(filters.length, 2);
    for (const module of ['finance', 'orders']) {
        const spec = frontend + '/tests/ui-' + module + '-layout.spec.ts';
        assert(selects(spec));
        assert.throws(() => browserPlan([...files, spec], { fileExists: file => file !== spec }), /layout\.spec\.ts/);
    }
    assert.throws(() => browserPlan([sourceDir + 'main.tsx'], { fileExists: () => false }), /frontend\.spec\.ts/);
});

test('config-only Playwright changes validate discovery instead of running every scenario', () => {
    const checks = buildPlan({
        mergeBase: 'a'.repeat(40), head: 'b'.repeat(40),
        changes: [{ file: 'BotSalesAI_Frontend/playwright.config.ts', category: 'Frontend' }],
    });
    assert(checks.find(check => check.id === 'frontend:playwright:list').args.includes('--list'));
    assert(!checks.some(check => check.id === 'frontend:build:demo'));
});

test('report-only and base options are explicit; invalid options fail', () => {
    assert.deepEqual(parseArguments([]), { base: 'origin/main', plan: false, help: false });
    assert.deepEqual(parseArguments(['--plan', '--base', 'HEAD~1']), { base: 'HEAD~1', plan: true, help: false });
    assert.equal(parseArguments(['--help']).help, true);
    assert.throws(() => parseArguments(['--base', '--plan']), /--base/);
    assert.throws(() => parseArguments(['--unknown']), /--unknown/);
});

function repository(t) {
    const temp = realpathSync(os.tmpdir());
    const root = mkdtempSync(path.join(temp, 'botsales-pre-push-test-'));
    t.after(() => {
        assert.equal(path.dirname(realpathSync(root)), temp);
        assert(path.basename(root).startsWith('botsales-pre-push-test-'));
        rmSync(root, { recursive: true, force: true });
    });
    const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=.git/no-hooks',
        '-c', 'commit.gpgSign=false', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test',
        ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const put = (file, content) => {
        mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        writeFileSync(path.join(root, file), content);
    };
    git('init', '-q');
    put('name before.md', 'same\n');
    put('BotSalesAI_Frontend/apps/web/src/example.ts', 'one\n');
    put('.gitignore', 'ignored.tmp\n');
    git('add', '.');
    git('commit', '-qm', 'base');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    return { root, git, put };
}

test('managed pre-push rejects stale approval and dirty worktree before planning checks', t => {
    const { root, git, put } = repository(t);
    const approved = git('rev-parse', 'HEAD');
    git('commit', '--allow-empty', '-qm', 'next revision');
    const bundle = path.join(root, '.git', 'fixture-bundle');
    mkdirSync(bundle);
    const runner = path.join(bundle, 'pre-push-check.mjs');
    copyFileSync(cliPath, runner);
    copyFileSync(new URL('./check-repository-hygiene.mjs', import.meta.url),
        path.join(bundle, 'check-repository-hygiene.mjs'));
    const run = sha => spawnSync(process.execPath,
        [runner, '--worktree=' + root, '--approved-head=' + sha], { cwd: bundle, encoding: 'utf8' });
    const stale = run(approved);
    assert.ifError(stale.error);
    assert.equal(stale.status, 1);
    assert.match(stale.stderr, /HEAD không còn khớp SHA đã duyệt/);
    assert.equal(stale.stdout, '');

    put('name before.md', 'unstaged\n');
    const dirty = run(git('rev-parse', 'HEAD'));
    assert.ifError(dirty.error);
    assert.equal(dirty.status, 1);
    assert.match(dirty.stderr, /Worktree còn thay đổi/);
    assert.equal(dirty.stdout, '');
});

test('Git distinguishes committed rename paths, overlapping staged/unstaged edits and untracked files', t => {
    const { root, git, put } = repository(t);
    const before = git('rev-parse', 'HEAD');
    git('mv', 'name before.md', 'name after.md');
    git('commit', '-qm', 'rename');
    put('BotSalesAI_Frontend/apps/web/src/example.ts', 'two\n');
    git('add', 'BotSalesAI_Frontend/apps/web/src/example.ts');
    put('BotSalesAI_Frontend/apps/web/src/example.ts', 'three\n');
    put('Khoảng cách.md', 'local\n');
    put('ignored.tmp', 'ignored\n');

    const result = collectChanges(root, 'origin/main');
    assert.equal(result.mergeBase, before);
    assert.equal(result.head, git('rev-parse', 'HEAD'));
    assert.deepEqual(Object.fromEntries(result.changes.map(({file, states}) => [file, states])), {
        'name before.md': ['committed'], 'name after.md': ['committed'],
        'BotSalesAI_Frontend/apps/web/src/example.ts': ['staged', 'unstaged'],
        'Khoảng cách.md': ['untracked'],
    });
    assert.throws(() => collectChanges(root, 'missing-base'), /missing-base/);
});

test('--plan works from a subdirectory and reports the choices without running them', t => {
    const { root, git, put } = repository(t);
    for (const file of [routeManifest, routeMatrix, routeSpec]) put(file, readFileSync(new URL('../../' + file, import.meta.url)));
    git('add', '.');
    git('commit', '-qm', 'route metadata');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    put('BotSalesAI_Frontend/apps/web/src/example.ts', 'updated\n');
    git('add', '.');
    const result = execFileSync(process.execPath, [cliPath, '--plan', '--verify-frontend'], {
        cwd: path.join(root, 'BotSalesAI_Frontend'), encoding: 'utf8',
    });
    assert.match(result, /example\.ts/);
    assert.match(result, /typecheck/);
    assert.match(result, /frontend:verify/);
    assert.match(result, /frontend:playwright/);
    assert.match(result, /--grep/);
    assert.match(result, /chưa chạy/i);
    assert.match(result, /working tree/i);
    assert.doesNotMatch(result, /Đang chạy|Tổng thời gian|Bước chậm nhất/);
});

test('planning rejects missing, mismatched and duplicate route data in the current worktree', t => {
    const { root, put } = repository(t);
    const plan = () => browserPlan([sourceDir + 'main.tsx'], { root });
    assert.throws(plan, /route-manifest\.json/);
    const route = { id: 'R01', path: '/login', module: 'workspace' };
    const owner = { routeId: 'R01', route: '/login', source: 'apps/web/src/modules/workspace/index.tsx' };
    put(routeManifest, JSON.stringify({ routes: [route] }));
    assert.throws(plan, /route-implementation\.json/);
    put(routeMatrix, JSON.stringify([{ ...owner, route: '/wrong' }]));
    assert.throws(plan, /R01/);
    put(routeManifest, JSON.stringify({ routes: [route, { ...route, id: 'R02' }] }));
    put(routeMatrix, JSON.stringify([owner, owner]));
    assert.throws(plan, /trùng ID/);
});

test('pre-push gives frontend verify a private temporary directory and preserves existing reports', t => {
    const { root, put } = repository(t);
    const temp = path.join(root, '.git');
    const report = frontend + '/evidence/source-check.json';
    put(frontend + '/scripts/example.ts', 'updated\n');
    put(report, 'original');
    put('.git/npm.mjs', [
        "import { mkdirSync, writeFileSync } from 'node:fs';",
        "if (process.argv[3] === 'verify') {",
        "    const dir = process.env.BOTSALES_PRE_PUSH_EVIDENCE_DIR || 'evidence';",
        '    mkdirSync(dir, { recursive: true });',
        "    writeFileSync(dir + '/source-check.json', 'current');",
        '}',
    ].join('\n'));
    const result = spawnSync(process.execPath, [cliPath], {
        cwd: root, encoding: 'utf8', env: { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp,
            npm_execpath: path.join(temp, 'npm.mjs'), BOTSALES_PRE_PUSH_EVIDENCE_DIR: path.dirname(path.join(root, report)) },
    });
    assert.equal(result.status, 1, result.stderr); // The fixture lacks the mandatory S17 report and ledger.
    assert.match(result.stderr, /S17-current-evidence/);
    assert.match(result.stdout, /Tổng thời gian \d+\.\d{2} s/);
    assert.match(result.stdout, /Bước chậm nhất [\w:-]+ \(\d+\.\d{2} s\)/);
    assert.equal(readFileSync(path.join(root, report), 'utf8'), 'original');
    const dirs = readdirSync(temp).filter(name => name.startsWith('botsales-pre-push-'));
    assert.equal(dirs.length, 1, result.stderr);
    assert.equal(readFileSync(path.join(temp, dirs[0], 'evidence/source-check.json'), 'utf8'), 'current');
});

const scripts = ['generate:check', 'lint', 'typecheck', 'test'];
const finished = (script, exitCode = 0) => 'VERIFY_STEP_FINISHED=' + JSON.stringify({ script, exitCode, seconds: 1 });
const success = scripts.map(script => finished(script)).join('\n');

function verifyPlan(...files) {
    return buildPlan({ changes: files.map(file => ({ file, category: classifyPath(file) })) }, { verifyFrontend: true });
}

test('frontend verify is automatic and the legacy flag leaves selection unchanged', () => {
    assert.equal(parseArguments(['--verify-frontend']).verifyFrontend, true);
    for (const file of [frontend + '/app.ts', frontend + '/docs/route-implementation.json', frontend + '/tsconfig.json',
        '.github/workflows/frontend.yml', 'botsales-kit/contracts/openapi.json', 'botsales-kit/design/tokens.json']) {
        const ids = selection(file);
        assert.deepEqual(verifyPlan(file).map(check => check.id), ids);
        assert.equal(ids.filter(id => id === 'frontend:verify').length, 1, file);
        assert(ids.indexOf('frontend:verify') < ids.indexOf('frontend:generate:check'));
    }
    for (const file of ['README.md', 'botsales-kit/design/README.md', frontend + '/evidence/demo/index.ts',
        'BotSalesAI_Backend/apps/api/src/app.ts']) {
        assert(!verifyPlan(file).some(check => check.id === 'frontend:verify'));
    }
});

function verifyFixture(t) {
    const { root, put } = repository(t);
    for (const file of ['package.json', 'scripts/run-verify.mjs']) {
        const dest = path.join(root, frontend, file);
        mkdirSync(path.dirname(dest), { recursive: true });
        copyFileSync(new URL('../../' + frontend + '/' + file, import.meta.url), dest);
    }
    const plan = verifyPlan(frontend + '/tests/example.spec.ts', frontend + '/tests/extra.test.mjs',
        'BotSalesAI_Backend/index.ts').filter(check => /^(frontend|backend):/.test(check.id));
    const execute = (output, ok = true, during = () => {}) => {
        const seen = [];
        const run = createFrontendRunner(root, (check, cwd, env, onOutput) => {
            seen.push(check.id);
            if (check.id !== 'frontend:verify') return true;
            during();
            onOutput(output);
            return ok;
        });
        const result = runChecks(plan, check => run(check, {}), () => {});
        return { ...result, seen };
    };
    return { plan, execute, put };
}

test('only same-run successful matching steps are reused, leaving other checks and dependencies intact', t => {
    const { execute, plan } = verifyFixture(t);
    const result = execute(success);
    assert.deepEqual(result.seen, ['frontend:verify', 'frontend:node-tests', 'frontend:build:demo',
        'frontend:playwright', 'backend:verify']);
    assert.deepEqual(result.passed, plan.map(check => check.id));
    plan.find(check => check.id === 'frontend:lint').args.push('--fix');
    assert(execute(success).seen.includes('frontend:lint'));
    assert.deepEqual(execute('').seen, plan.map(check => check.id));
});

test('missing, duplicate, non-numeric or failed steps rerun and failed verify blocks the overall result', t => {
    const { execute, plan } = verifyFixture(t);
    const invalid = [finished('lint'), finished('lint'), finished('typecheck', '0'), finished('test', 1)].join('\n');
    assert.deepEqual(execute(invalid).seen, plan.map(check => check.id));
    const failed = execute(success, false);
    assert.deepEqual(failed.failed, ['frontend:verify']);
    assert.deepEqual(failed.seen, plan.map(check => check.id));
});

test('changes to source, package or official runner prevent reuse', t => {
    const manifest = JSON.parse(readFileSync(new URL('../../' + frontend + '/package.json', import.meta.url)));
    for (const file of ['apps/web/src/example.ts', 'package.json', 'scripts/run-verify.mjs']) {
        const { execute, put, plan } = verifyFixture(t);
        const content = file === 'package.json' ? JSON.stringify({ ...manifest, description: 'edited' }) : 'edited';
        const result = execute(success, true, () => put(frontend + '/' + file, content));
        assert.deepEqual(result.seen, plan.map(check => check.id), file);
    }
});

test('failed checks block dependents while independent checks still run', () => {
    const seen = [];
    const checks = [{ id: 'build' }, { id: 'browser', requires: ['build'] }, { id: 'evidence' }];
    const result = runChecks(checks, check => {
        seen.push(check.id);
        return check.id !== 'build';
    }, () => {});
    assert.deepEqual(seen, ['build', 'evidence']);
    assert.deepEqual(result, { passed: ['evidence'], failed: ['build'], skipped: ['browser'] });
});

test('timing includes a throwing check and excludes skipped dependents', () => {
    const logs = [];
    const checks = [{ id: 'build' }, { id: 'browser', requires: ['build'] }];
    const result = runChecks(checks, () => { throw new Error('failed'); }, line => logs.push(line));
    assert.deepEqual(result, { passed: [], failed: ['build'], skipped: ['browser'] });
    assert.match(logs.at(-1), /^Bước chậm nhất build \(\d+\.\d{2} s\)/);
});
