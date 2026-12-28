import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { checkRepository } from './check-repository-hygiene.mjs';

const frontend = 'BotSalesAI_Frontend';
const backend = 'BotSalesAI_Backend';
const kit = 'botsales-kit';
const dependencyFile = /\/(?:package(?:-lock)?\.json|npm-shrinkwrap\.json|\.npmrc)$/;
const stateLabels = {
    committed: 'đã commit',
    staged: 'đã stage',
    unstaged: 'chưa stage',
    untracked: 'chưa được theo dõi',
};
const noExternalDiff = ['--no-ext-diff', '--no-textconv', '--no-renames'];

function git(root, args) {
    return execFileSync('git', ['--no-replace-objects', '-C', path.resolve(root), ...args], {
        cwd: path.dirname(process.execPath), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024,
    });
}

export function parseArguments(args) {
    const options = { base: 'origin/main', plan: false, help: false };
    for (let index = 0; index < args.length; index++) {
        const arg = args[index];
        if (arg === '--plan') options.plan = true;
        else if (arg === '--verify-frontend') options.verifyFrontend = true;
        else if (arg === '--help' || arg === '-h') options.help = true;
        else if (arg === '--base') {
            const ref = args[++index];
            if (!ref || ref.startsWith('-')) throw new Error('--base cần một ref hoặc SHA Git.');
            options.base = ref;
        } else throw new Error('Tham số không hợp lệ ' + JSON.stringify(arg));
    }
    return options;
}

export function classifyPath(file) {
    // Backend apps/* can contain real packages named docs or evidence.
    const [area, directory] = file.split('/', 2);
    const section = area === frontend || area === backend ? directory : file;
    if (/(^|\/)(evidence|frontend-evidence|backend-evidence)(\/|$)/.test(section)) return 'Bằng chứng';
    if (/\.mdx?$/i.test(file) || (section === 'docs' && dependencyFile.test(file))) return 'Tài liệu';
    if (file.startsWith(kit + '/contracts/') || file.startsWith(kit + '/fixtures/')) return 'Hợp đồng dùng chung';
    if (file.startsWith(frontend + '/')) return 'Frontend';
    if (file.startsWith(backend + '/')) return 'Backend';
    if (file.startsWith(kit + '/')) return 'Kit';
    if (/^(\.github|\.githooks|scripts)\//.test(file) || ['.gitattributes', '.gitignore', '.editorconfig'].includes(file)) {
        return 'CI và công cụ repo';
    }
    return 'Khác';
}

export function collectChanges(root, baseRef) {
    const head = git(root, ['rev-parse', '--verify', 'HEAD^{commit}']).trim();
    let base;
    try {
        base = git(root, ['rev-parse', '--verify', '--end-of-options', baseRef + '^{commit}']).trim();
    } catch {
        throw new Error('Không tìm thấy mốc Git ' + JSON.stringify(baseRef) + '. Cập nhật ref hoặc truyền --base REF.');
    }
    let mergeBase;
    try {
        mergeBase = git(root, ['merge-base', base, head]).trim();
    } catch {
        throw new Error('HEAD và ' + JSON.stringify(baseRef) + ' chưa có tổ tiên chung trong checkout này.');
    }

    const diff = ['diff', '--name-only', '-z', ...noExternalDiff];
    const sources = {
        committed: [...diff, mergeBase, head, '--'],
        staged: [...diff, '--cached', head, '--'],
        unstaged: [...diff, '--'],
        untracked: ['ls-files', '--others', '--exclude-standard', '-z'],
    };
    const statesByFile = new Map();
    for (const [state, args] of Object.entries(sources)) {
        for (const file of git(root, args).split('\0').filter(Boolean)) {
            if (!statesByFile.has(file)) statesByFile.set(file, []);
            statesByFile.get(file).push(state);
        }
    }
    const changes = [...statesByFile].sort(([left], [right]) => left.localeCompare(right))
        .map(([file, states]) => ({ file, states, category: classifyPath(file) }));
    return { baseRef, base, head, mergeBase, changes };
}

function npmCheck(workspace, script, requires = []) {
    return {
        id: (workspace === frontend ? 'frontend:' : 'backend:') + script,
        tool: 'npm', cwd: workspace, args: ['run', script], requires,
    };
}

function nodeCheck(id, cwd, args, requires = [], browser = false) {
    return { id, tool: 'node', cwd, args, requires, browser };
}

function playwrightPath(file) {
    // Playwright matches absolute paths. Anchor the literal suffix on both platforms.
    return file.split('/').map(segment => segment.replace(/[.*+?^$|()[\]{}\\]/g, '\\$&'))
        .join('[/\\\\]') + '$';
}

const routeSpec = 'tests/frontend.spec.ts';
const routeManifest = kit + '/contracts/route-manifest.json';
const routeMatrix = frontend + '/docs/route-implementation.json';

function sourceSpecs(changes, root) {
    const sources = new Set(changes.filter(({ file, category }) => category === 'Frontend'
        && /^BotSalesAI_Frontend\/(?:apps\/web|packages\/[^/]+)\/src\//.test(file))
        .map(({ file }) => file.slice(frontend.length + 1)));
    const specs = new Set();
    if (changes.some(({ file }) => file === routeManifest || file === routeMatrix)) specs.add(routeSpec);
    if (!sources.size && !specs.size) return specs;

    const read = file => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
    const { routes } = read(routeManifest);
    const owners = read(routeMatrix);
    const byId = new Map(routes.map(route => [route.id, route]));
    if (!routes.length || byId.size !== routes.length || owners.length !== routes.length
        || new Set(owners.map(owner => owner.routeId)).size !== routes.length) {
        throw new Error('Danh mục route và ' + routeMatrix + ' không khớp hoặc trùng ID.');
    }
    const modules = new Set();
    const affected = new Set();
    for (const owner of owners) {
        const route = byId.get(owner.routeId);
        if (!route || route.path !== owner.route || !/^[a-z][a-z0-9-]*$/.test(route.module)
            || !owner.source?.startsWith('apps/web/src/modules/' + route.module + '/')) {
            throw new Error('Sai nguồn route ' + owner.routeId + ' trong ' + routeMatrix);
        }
        modules.add(route.module);
        if (sources.has(owner.source)) affected.add(route.id);
    }
    for (const file of sources) {
        const module = file.match(/^apps\/web\/src\/modules\/([^/]+)\//)?.[1];
        if (!modules.has(module)) specs.add(routeSpec); // Shared code or a module outside the known routes.
        else if (module === 'inbox') specs.add('tests/ui-inbox-parity.spec.ts');
        else if (module === 'reports') specs.add('tests/ui028-w25-reports-layout.spec.ts');
        else specs.add('tests/ui-' + module + '-layout.spec.ts');
        if (module === 'inventory') specs.add('tests/ui-remaining-tables.spec.ts');
    }
    // These pages have separate scenarios beyond the original module layout tests.
    for (const [ids, name] of [
        [['R55', 'R56'], 'ui-master-resources'],
        [['R57', 'R58', 'R59', 'R60'], 'ui-finance-management'],
        [['R61'], 'ui-consent-management'],
        [['R62', 'R63'], 'pilot-shipping-exceptions'],
        [['R64', 'R65', 'R66', 'R67'], 'p1-commerce-inventory'],
    ]) {
        if (ids.some(id => affected.has(id))) specs.add('tests/' + name + '.spec.ts');
    }
    return specs;
}

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));

export function buildPlan(changeSet, { fileExists = () => true, root = repositoryRoot } = {}) {
    const { changes, mergeBase, head } = changeSet;
    const hasCategory = category => changes.some(change => change.category === category);
    const hasDependencyChange = category => changes.some(change =>
        change.category === category && dependencyFile.test(change.file));
    const files = changes.map(change => change.file);
    const hasSharedContract = hasCategory('Hợp đồng dùng chung');
    const hasDesign = changes.some(change => change.category === 'Kit' && change.file.startsWith(kit + '/design/'));
    const hasFrontend = hasCategory('Frontend') || hasSharedContract || hasDesign || files.includes('.github/workflows/frontend.yml');
    const hasBackend = hasCategory('Backend') || hasSharedContract || files.includes('.github/workflows/backend.yml');
    const hasKit = hasCategory('Kit') || hasSharedContract;
    const checks = [
        { id: 'git:committed', tool: 'git', args: ['diff', '--check', ...noExternalDiff, mergeBase, head, '--'] },
        { id: 'git:staged', tool: 'git', args: ['diff', '--check', ...noExternalDiff, '--cached', head, '--'] },
        { id: 'git:unstaged', tool: 'git', args: ['diff', '--check', ...noExternalDiff, '--'] },
        { id: 'repository:hygiene', tool: 'hygiene' },
        { id: 'evidence:checksum', tool: 'evidence' },
    ];

    if (hasCategory('CI và công cụ repo')) {
        const tests = [...new Set([
            'check-repository-hygiene', 'require-success', 'pre-push-check', 'pre-push-evidence', 'git-hooks', 'watch-ci',
        ].map(name => '.github/scripts/' + name + '.test.mjs').concat(
            files.filter(file => file.startsWith('.github/scripts/') && file.endsWith('.test.mjs')),
        ))].filter(fileExists);
        checks.push(nodeCheck('repository:tests', '.', ['--test', ...tests]));
    }
    if (hasKit) checks.push(nodeCheck('kit:plan', '.', ['botsales-kit/scripts/progress.mjs', 'validate']));
    if (hasDependencyChange('Frontend')) {
        checks.push({ id: 'frontend:audit', tool: 'npm', cwd: frontend, args: ['audit', '--audit-level=low'] });
    }
    if (hasDependencyChange('Backend')) {
        checks.push({ id: 'backend:audit', tool: 'npm', cwd: backend, args: ['audit', '--include=dev', '--audit-level=high'] });
    }
    if (hasFrontend) {
        checks.push(npmCheck(frontend, 'verify'));
        checks.push(...reusableScripts.map(script => npmCheck(frontend, script)));
        const survivingTests = files.filter(file => file.startsWith(frontend + '/tests/') && fileExists(file))
            .map(file => file.slice(frontend.length + 1));
        const nodeTests = survivingTests.filter(file => file.endsWith('.test.mjs'));
        if (nodeTests.length) checks.push(nodeCheck('frontend:node-tests', frontend, ['--test', ...nodeTests]));

        const builtSpecName = '/built-demo-regression.spec.ts';
        const browserSpecs = new Set(survivingTests.filter(file => file.endsWith('.spec.ts') && !file.endsWith(builtSpecName)));
        const changedSpecs = browserSpecs.size;
        for (const spec of sourceSpecs(changes, root)) {
            if (!fileExists(frontend + '/' + spec)) throw new Error('Thiếu tệp kiểm thử ' + spec);
            browserSpecs.add(spec);
        }
        const builtSpec = survivingTests.some(file => file.endsWith(builtSpecName));
        const browserArgs = ['node_modules/@playwright/test/cli.js', 'test', '--forbid-only', '--retries=0'];
        if (browserSpecs.size || builtSpec) {
            checks.push(npmCheck(frontend, 'build:demo', ['frontend:generate:check']));
        }
        if (browserSpecs.size) {
            const filters = [...browserSpecs].map(playwrightPath);
            if (!changedSpecs && browserSpecs.size === 1 && browserSpecs.has(routeSpec)) {
                filters.push('--grep', 'all canonical routes render inside the real React demo application');
            }
            checks.push(nodeCheck('frontend:playwright', frontend, [...browserArgs, ...filters],
                ['frontend:build:demo'], true));
        } else if (files.includes(frontend + '/playwright.config.ts')) {
            checks.push(nodeCheck('frontend:playwright:list', frontend, [...browserArgs, '--list'], [], true));
        }
        if (builtSpec) {
            checks.push(nodeCheck('frontend:playwright:built-demo', frontend,
                [...browserArgs, '--config', 'playwright.built-demo.config.ts'], ['frontend:build:demo'], true));
        } else if (files.includes(frontend + '/playwright.built-demo.config.ts')) {
            checks.push(nodeCheck('frontend:playwright:built-demo:list', frontend,
                [...browserArgs, '--config', 'playwright.built-demo.config.ts', '--list'], [], true));
        }
    }
    if (hasBackend) checks.push(npmCheck(backend, 'verify'));
    return checks;
}

export function runChecks(checks, run, log = console.log) {
    const passed = [];
    const failed = [];
    const skipped = [];
    let slowest;
    for (const check of checks) {
        const unavailable = (check.requires ?? []).filter(id => !passed.includes(id));
        if (unavailable.length) {
            log('Bỏ qua ' + check.id + ' vì chưa đạt ' + unavailable.join(', '));
            skipped.push(check.id);
            continue;
        }
        log('Đang chạy ' + check.id);
        const start = performance.now();
        try {
            if (run(check)) passed.push(check.id);
            else failed.push(check.id);
        } catch (error) {
            log(check.id + ' lỗi ' + error.message);
            failed.push(check.id);
        }
        const elapsed = performance.now() - start;
        if (!slowest || elapsed > slowest.elapsed) slowest = { id: check.id, elapsed };
    }
    if (slowest) log('Bước chậm nhất ' + slowest.id + ' (' + (slowest.elapsed / 1000).toFixed(2) + ' s).');
    return { passed, failed, skipped };
}

function describeCheck(check) {
    return check.tool === 'hygiene' || check.tool === 'evidence'
        ? check.id
        : check.id + ' (' + (check.cwd ?? '.') + ') ' + check.tool + ' ' + check.args.map(arg => JSON.stringify(arg)).join(' ');
}

function reportPlan(changeSet, checks) {
    console.log('Mốc ' + changeSet.baseRef + ' tại ' + changeSet.base);
    console.log('Merge base ' + changeSet.mergeBase + ', HEAD ' + changeSet.head);
    const count = Object.keys(stateLabels).map(state =>
        stateLabels[state] + ' ' + changeSet.changes.filter(change => change.states.includes(state)).length);
    console.log(changeSet.changes.length + ' đường dẫn thay đổi (' + count.join(', ') + ')');
    for (const change of changeSet.changes) {
        console.log('  [' + change.category + '] ' + JSON.stringify(change.file) + ' (' +
            change.states.map(state => stateLabels[state]).join(', ') + ')');
    }
    const isDirty = changeSet.changes.some(change => change.states.some(state => state !== 'committed'));
    console.log(isDirty ? 'Phạm vi kiểm thử là working tree hiện tại, gồm các thay đổi local.'
        : 'Phạm vi kiểm thử là checkout sạch hiện tại của HEAD.');
    console.log('Bộ kiểm đã chọn');
    for (const check of checks) console.log('  ' + describeCheck(check));
}

// Re-evaluate this allowlist and the runner's output contract when run-verify.mjs changes.
const runnerHash = 'c26dd869e17ab10498ce4793a1dc70314f35152da7be941487b497c5f4d49cc9';
const reusableScripts = ['generate:check', 'lint', 'typecheck', 'test'];

function frontendInputs(root) {
    try {
        const read = file => readFileSync(path.join(root, file));
        const runner = read(frontend + '/scripts/run-verify.mjs');
        if (createHash('sha256').update(runner).digest('hex') !== runnerHash) return;
        const { scripts } = JSON.parse(read(frontend + '/package.json'));
        if (scripts.verify !== 'node scripts/run-verify.mjs' || scripts.preverify || scripts.postverify) return;
        const files = git(root, ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--',
            frontend, ':(exclude)' + frontend + '/evidence', kit + '/contracts', kit + '/design', kit + '/fixtures']);
        const hash = createHash('sha256').update(runner).update(read(frontend + '/package.json'));
        for (const file of files.split('\0').filter(Boolean)) {
            const data = read(file);
            hash.update(file + '\0' + data.length + '\0').update(data);
        }
        return hash.digest('hex');
    } catch {
        // Missing or unreadable inputs make the ordinary checks necessary.
        return undefined;
    }
}

function successfulSteps(output) {
    const entries = new Map();
    for (const line of output.split(/\r?\n/)) {
        if (!line.startsWith('VERIFY_STEP_FINISHED=')) continue;
        try {
            const { script, exitCode } = JSON.parse(line.slice('VERIFY_STEP_FINISHED='.length));
            entries.set(script, !entries.has(script) && exitCode === 0);
        } catch {
            return [];
        }
    }
    return reusableScripts.filter(script => entries.get(script)).map(script => npmCheck(frontend, script));
}

export function createFrontendRunner(root, spawn = spawnCheck) {
    let inputs, environment;
    let completed = [];
    return (check, env) => {
        if (isDeepStrictEqual(check, npmCheck(frontend, 'verify'))) {
            inputs = frontendInputs(root);
            environment = { ...env };
            completed = [];
            let output = '';
            const ok = spawn(check, root, env, text => { output = text; });
            if (ok && inputs) completed = successfulSteps(output);
            return ok;
        }
        if (completed.some(step => isDeepStrictEqual(step, check))) {
            if (isDeepStrictEqual(environment, env) && frontendInputs(root) === inputs) {
                console.log('Dùng lại ' + check.id + ' từ frontend:verify vừa đạt.');
                return true;
            }
            completed = [];
        }
        return spawn(check, root, env);
    };
}

function spawnCheck(check, root, env, onOutput) {
    let executable = check.tool === 'node' ? process.execPath : check.tool;
    let args = check.args;
    let cwd = path.resolve(root, check.cwd ?? '.');
    if (check.tool === 'git') {
        args = ['--no-replace-objects', '-C', cwd, ...args];
        cwd = path.dirname(process.execPath);
    } else if (check.tool === 'npm') {
        if (process.env.npm_execpath && existsSync(process.env.npm_execpath)) {
            executable = process.execPath;
            args = [process.env.npm_execpath, ...check.args];
        } else if (process.platform === 'win32') {
            // npm.cmd needs cmd.exe. buildPlan supplies only fixed npm arguments here.
            executable = process.env.ComSpec || 'cmd.exe';
            args = ['/d', '/s', '/c', 'npm.cmd ' + check.args.join(' ')];
        }
    }
    const result = spawnSync(executable, args, {
        cwd,
        stdio: onOutput ? ['inherit', 'pipe', 'inherit'] : 'inherit', windowsHide: true, env,
        maxBuffer: 64 * 1024 * 1024,
    });
    if (onOutput && result.stdout) {
        process.stdout.write(result.stdout);
        onOutput(result.stdout.toString('utf8'));
    }
    if (result.error) throw result.error;
    if (result.status !== 0) console.error(check.id + ' kết thúc với ' + (result.status ?? result.signal));
    return result.status === 0;
}

async function main() {
    const start = performance.now();
    const args = process.argv.slice(2);
    const installed = args[0]?.startsWith('--worktree=');
    const worktree = installed ? args.shift().slice('--worktree='.length) : process.cwd();
    if (!worktree) throw new Error('Thiếu đường dẫn worktree.');
    const approvedHead = installed ? /^--approved-head=([0-9a-f]{40}|[0-9a-f]{64})$/.exec(args.shift() ?? '')?.[1] : undefined;
    if (installed && !approvedHead) throw new Error('Thiếu SHA được duyệt cho bộ kiểm đã cài.');
    const options = parseArguments(args);
    if (options.help) {
        console.log('node .github/scripts/pre-push-check.mjs [--base REF] [--plan] [--verify-frontend]');
        console.log('--base REF   Mốc Git để tính merge base, mặc định origin/main đã có trên máy.');
        console.log('--plan       Chỉ xem tệp và bộ kiểm sẽ chạy.');
        console.log('--verify-frontend   Giữ để tương thích. Frontend tự chạy npm run verify khi có thay đổi liên quan.');
        return;
    }
    const root = git(worktree, ['rev-parse', '--show-toplevel']).trim();
    const verifyHead = () => {
        if (approvedHead && git(root, ['rev-parse', '--verify', 'HEAD']).trim() !== approvedHead) {
            throw new Error('HEAD không còn khớp SHA đã duyệt của bộ hook.');
        }
    };
    const verifyCheckout = () => {
        if (!approvedHead) return;
        verifyHead();
        if (git(root, ['status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none'])) {
            throw new Error('Worktree còn thay đổi. Hãy commit hoặc cất thay đổi trước khi đẩy.');
        }
        verifyHead();
    };
    verifyCheckout();
    const changeSet = collectChanges(root, options.base);
    if (approvedHead && changeSet.head !== approvedHead) throw new Error('HEAD thay đổi khi chọn bộ kiểm.');
    const plan = buildPlan(changeSet, { root, fileExists: file => existsSync(path.join(root, file)) });
    reportPlan(changeSet, plan);
    if (options.plan) {
        console.log('Chế độ báo cáo, chưa chạy kiểm tra.');
        return;
    }

    const { checkEvidence } = await import('./pre-push-evidence.mjs');
    const runCommand = createFrontendRunner(root, (check, ...spawnArgs) => {
        const runsCheckoutCode = check.tool === 'node' || check.tool === 'npm';
        if (runsCheckoutCode) verifyCheckout();
        const ok = spawnCheck(check, ...spawnArgs);
        if (runsCheckoutCode) verifyHead();
        return ok;
    });
    let artifactRoot;
    const run = check => {
        if (check.tool === 'hygiene') {
            const result = checkRepository(root);
            console.log(result.trackedPaths + ' đường dẫn trong Git index, ' + result.violations.length + ' vi phạm.');
            for (const issue of result.violations) {
                console.error(issue.rule + ' ' + JSON.stringify(issue.path) + ' ' + issue.detail);
            }
            return result.violations.length === 0;
        }
        if (check.tool === 'evidence') {
            const result = checkEvidence(root);
            console.log(result.checked + ' hồ sơ đã kiểm, ' + result.issues.length + ' vấn đề.');
            for (const issue of result.issues) console.error(issue);
            return result.issues.length === 0;
        }
        const env = { ...process.env };
        if (check.cwd === frontend) {
            if (!artifactRoot) {
                artifactRoot = mkdtempSync(path.join(os.tmpdir(), 'botsales-pre-push-'));
                console.log('Thư mục kết quả Frontend ' + artifactRoot);
            }
            env.BOTSALES_PRE_PUSH_EVIDENCE_DIR = path.join(artifactRoot, 'evidence');
        }
        if (check.browser) {
            env.BOTSALES_ARTIFACT_ROOT = artifactRoot;
            env.BOTSALES_E2E_RUNTIME = 'preview';
        }
        if (check.browser || check.id === 'frontend:build:demo') env.VITE_E2E_MOCK_CONTROL = '1';
        return runCommand(check, env);
    };
    const result = runChecks(plan, run);
    verifyHead();
    console.log('Kết quả kiểm cục bộ ' + result.passed.length + ' đạt, ' +
        result.failed.length + ' lỗi, ' + result.skipped.length + ' bỏ qua. Tổng thời gian ' +
        ((performance.now() - start) / 1000).toFixed(2) + ' s. CI đầy đủ chạy trên PR và main.');
    if (result.failed.length || result.skipped.length) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    try {
        await main();
    } catch (error) {
        console.error('Lỗi kiểm trước push ' + error.message);
        process.exitCode = 1;
    }
}
