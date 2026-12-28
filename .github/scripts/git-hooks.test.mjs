import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
    chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync,
    symlinkSync, utimesSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { buildPlan, classifyPath } from './pre-push-check.mjs';

const hooks = ['pre-commit', 'post-commit', 'pre-push'];
const copiedScripts = [
    '.github/scripts/check-repository-hygiene.mjs',
    '.github/scripts/graphify-post-commit.mjs',
    '.github/scripts/pre-push-evidence.mjs',
    'BotSalesAI_Frontend/scripts/validate-ui-evidence.mjs',
    'botsales-kit/scripts/planning-fingerprints.mjs',
];

function repository(t) {
    const temp = realpathSync(tmpdir());
    const cwd = mkdtempSync(path.join(temp, 'botsales-hooks-'));
    t.after(() => {
        assert.equal(path.dirname(realpathSync(cwd)), temp);
        assert(path.basename(cwd).startsWith('botsales-hooks-'));
        rmSync(cwd, { recursive: true, force: true });
    });
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
    env.GIT_CONFIG_NOSYSTEM = '1';
    env.GIT_CONFIG_GLOBAL = path.join(cwd, '.git/fixture-global');
    env.GIT_ALLOW_PROTOCOL = 'file';
    env.CHECK_STATUS = '0';
    const git = (...args) => execFileSync('git', ['-c', 'core.hooksPath=.git/no-hooks', ...args],
        { cwd, env, encoding: 'utf8', stdio: 'pipe' }).trim();
    const put = (file, text) => writeFileSync(path.join(cwd, file), text);
    git('init', '-q', '-b', 'topic');
    mkdirSync(path.join(cwd, '.github/scripts'), { recursive: true });
    mkdirSync(path.join(cwd, '.githooks'));
    for (const hook of hooks) {
        const file = path.join(cwd, '.githooks', hook);
        copyFileSync(new URL('../../.githooks/' + hook, import.meta.url), file);
        chmodSync(file, 0o755);
    }
    for (const relative of [...copiedScripts, '.github/scripts/install-git-hooks.mjs']) {
        const file = path.join(cwd, relative);
        mkdirSync(path.dirname(file), { recursive: true });
        copyFileSync(new URL('../../' + relative, import.meta.url), file);
    }
    put('.github/scripts/pre-push-check.mjs', [
        "import { appendFileSync } from 'node:fs';",
        "import path from 'node:path';",
        "const root = process.argv[2].slice('--worktree='.length);",
        "appendFileSync(path.join(root, '.git/calls'), 'x');",
        'if (process.env.GIT_DIR || process.env.GIT_INDEX_FILE) process.exit(9);',
        'process.exitCode = Number(process.env.CHECK_STATUS);',
    ].join('\n'));
    put('.git/calls', '');
    put('source.txt', 'base\n');
    git('add', '-f', '.');
    git('update-index', '--chmod=+x', '--', ...hooks.map(hook => '.githooks/' + hook));
    git('-c', 'commit.gpgSign=false', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '-qm', 'base');
    const run = (name, input = '', checkStatus = 0) => {
        put('.git/hook-input', input);
        const result = spawnSync('git', ['hook', 'run', '--to-stdin=.git/hook-input', name], {
            cwd, encoding: 'utf8', env: { ...env, GIT_DIR: '.git', GIT_INDEX_FILE: path.join(cwd, '.git/index'), CHECK_STATUS: checkStatus },
        });
        assert.ifError(result.error);
        return result;
    };
    return { cwd, env, git, put, run, calls: () => readFileSync(path.join(cwd, '.git/calls'), 'utf8') };
}

function command({ cwd, env }, program, ...args) {
    const result = spawnSync(program, args, { cwd, env, encoding: 'utf8' });
    assert.ifError(result.error);
    return result;
}

const head = fixture => command(fixture, 'git', 'rev-parse', 'HEAD').stdout.trim();
const install = (fixture, sha = head(fixture)) =>
    command(fixture, process.execPath, '.github/scripts/install-git-hooks.mjs', '--approve=' + sha);
const configuredHooks = fixture => command(fixture, 'git', 'config', '--worktree', '--get-all', 'core.hooksPath').stdout.trim();

function installedHooks(fixture) {
    const gitDir = realpathSync.native(command(fixture, 'git', 'rev-parse', '--absolute-git-dir').stdout.trim());
    const sha = head(fixture);
    const expected = path.join(gitDir, 'botsales-hooks', sha, '.githooks');
    assert(path.isAbsolute(configuredHooks(fixture)));
    assert.equal(path.normalize(configuredHooks(fixture)), expected);
    assert.equal(readFileSync(path.join(expected, '../approved-head'), 'utf8'), sha + '\n');
    return expected;
}

function windowsAlias(cwd) {
    const alias = path.join(path.dirname(cwd), path.basename(cwd).toUpperCase());
    assert.notEqual(alias, cwd);
    assert.equal(realpathSync.native(alias), realpathSync.native(cwd));
    return alias;
}

test('Windows installer accepts another spelling of the same worktree', { skip: process.platform !== 'win32' }, t => {
    const { cwd, env } = repository(t);
    const fixture = { cwd: windowsAlias(cwd), env };
    const result = install(fixture);
    assert.equal(result.status, 0, result.stderr);
    installedHooks(fixture);
});

test('installer enables only this checkout once and Git enforces the hook on real local pushes', t => {
    const fixture = repository(t);
    const { git, calls, env } = fixture;
    git('init', '--bare', '-q', '-b', 'main', '.git/remote');
    mkdirSync(path.join(fixture.cwd, '.git/hooks'), { recursive: true });
    fixture.put('.git/hooks/post-commit.graphify.disabled', 'disabled');
    for (let i = 0; i < 2; i++) {
        const result = install(fixture);
        assert.equal(result.status, 0, result.stderr);
        assert.equal(git('config', '--local', '--get-all', 'extensions.worktreeConfig'), 'true');
        installedHooks(fixture);
        assert.equal(command(fixture, 'git', 'config', '--local', '--get-all', 'core.hooksPath').status, 1);
    }
    assert.equal(readFileSync(path.join(fixture.cwd, '.git/hooks/post-commit.graphify.disabled'), 'utf8'), 'disabled');
    const push = branch => command(fixture, 'git', 'push', '.git/remote', 'HEAD:refs/heads/' + branch);
    const blocked = push('main');
    assert.equal(blocked.status, 1);
    assert.match(blocked.stderr, /pre-push: .*main/);
    assert.equal(calls(), '');
    env.CHECK_STATUS = '23';
    assert.equal(push('topic').status, 1);
    assert.equal(git('ls-remote', '--heads', '.git/remote'), '');
    env.CHECK_STATUS = '0';
    const pushed = push('topic');
    assert.equal(pushed.status, 0, pushed.stderr);
    assert.equal(git('ls-remote', '--heads', '.git/remote'), git('rev-parse', 'HEAD') + '\trefs/heads/topic');
    assert.equal(calls(), 'xx');

    const previousHooks = installedHooks(fixture);
    const previousHead = head(fixture);
    git('-c', 'commit.gpgSign=false', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test',
        'commit', '--allow-empty', '-qm', 'next reviewed revision');
    assert.match(push('topic').stderr, /HEAD chưa được duyệt/);
    assert.equal(calls(), 'xx');
    assert.equal(install(fixture, previousHead).status, 1);
    assert.equal(path.normalize(configuredHooks(fixture)), previousHooks);
    const updated = install(fixture);
    assert.equal(updated.status, 0, updated.stderr);
    assert.notEqual(installedHooks(fixture), previousHooks);
    assert.equal(readFileSync(path.join(previousHooks, '../approved-head'), 'utf8'), previousHead + '\n');
    assert.equal(push('topic').status, 0);
    assert.equal(calls(), 'xxx');
});

test('installer requires approval and upgrades the legacy path using only approved Git blobs', t => {
    const fixture = repository(t);
    const { cwd, git, put } = fixture;
    const missing = command(fixture, process.execPath, '.github/scripts/install-git-hooks.mjs');
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /--approve/);
    assert.equal(configuredHooks(fixture), '');

    const installer = '.github/scripts/install-git-hooks.mjs';
    const source = readFileSync(path.join(cwd, installer), 'utf8');
    put(installer, source + '\n// uncommitted draft\n');
    const staleInstaller = install(fixture);
    assert.equal(staleInstaller.status, 1);
    assert.match(staleInstaller.stderr, /Bộ cài đang chạy không khớp/);
    assert.equal(configuredHooks(fixture), '');
    put(installer, source);

    git('config', '--local', 'extensions.worktreeConfig', 'true');
    git('config', '--worktree', 'core.hooksPath', '.githooks');
    const changed = '.github/scripts/pre-push-check.mjs';
    put(changed, '// uncommitted draft\n');
    const result = install(fixture);
    assert.equal(result.status, 0, result.stderr);
    const bundle = path.dirname(installedHooks(fixture));
    for (const relative of [...copiedScripts, changed, ...hooks.map(hook => '.githooks/' + hook)]) {
        const approved = command(fixture, 'git', 'show', 'HEAD:' + relative);
        assert.equal(approved.status, 0, approved.stderr);
        assert.equal(readFileSync(path.join(bundle, relative), 'utf8'), approved.stdout, relative);
    }
    assert.equal(readFileSync(path.join(cwd, changed), 'utf8'), '// uncommitted draft\n');
    writeFileSync(path.join(bundle, changed), '// changed snapshot\n');
    const refused = install(fixture);
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /không khớp/);
    assert.equal(readFileSync(path.join(bundle, changed), 'utf8'), '// changed snapshot\n');
});

test('installer leaves a linked storage directory untouched', t => {
    const fixture = repository(t);
    const outside = path.join(fixture.cwd, '.git/fixture-storage');
    mkdirSync(outside);
    symlinkSync(outside, path.join(fixture.cwd, '.git/botsales-hooks'), 'junction');
    const result = install(fixture);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Thư mục Git hook không hợp lệ/);
    assert.equal(configuredHooks(fixture), '');
    assert.deepEqual(readdirSync(outside), []);
});

test('installer checks a fresh clone and refuses extra hooks even on a repeated run', t => {
    const { git, cwd, env } = repository(t);
    const clone = { cwd: path.join(cwd, '.git/clone'), env };
    git('clone', '-q', '--no-local', '.', clone.cwd);
    const result = install(clone);
    assert.equal(result.status, 0, result.stderr);
    installedHooks(clone);
    writeFileSync(path.join(clone.cwd, '.githooks/post-checkout'), 'custom');
    assert.match(install(clone).stderr, /post-checkout/);
    rmSync(path.join(clone.cwd, '.githooks/post-checkout'));
    mkdirSync(path.join(clone.cwd, '.git/hooks'), { recursive: true });
    writeFileSync(path.join(clone.cwd, '.git/hooks/post-commit'), 'custom');
    assert.match(install(clone).stderr, /post-commit/);
});

test('installer keeps a linked worktree independent and refuses shared configuration migration', t => {
    const fixture = repository(t);
    const { git, cwd, env } = fixture;
    const linked = { cwd: path.join(cwd, '.git/linked'), env };
    git('worktree', 'add', '-q', '--detach', linked.cwd);
    assert.equal(install(linked).status, 1);
    assert.equal(install(fixture).status, 1);
    assert.equal(command(fixture, 'git', 'config', '--local', '--get', 'extensions.worktreeConfig').status, 1);
    git('config', '--local', 'extensions.worktreeConfig', 'true');
    const installed = install(linked);
    assert.equal(installed.status, 0, installed.stderr);
    assert(!installedHooks(linked).startsWith(linked.cwd + path.sep));
    assert.equal(command(fixture, 'git', 'config', '--get-all', 'core.hooksPath').status, 1);
    git('config', '--worktree', 'core.hooksPath', 'personal');
    assert.equal(install(fixture).status, 1);
    assert.equal(git('config', '--worktree', '--get-all', 'core.hooksPath'), 'personal');
    assert.equal(install(linked).status, 0);
});

test('installer preserves custom config, existing hooks and incomplete checkouts', t => {
    const fixture = repository(t);
    const { cwd, git, put } = fixture;
    const rejected = pattern => {
        const result = install(fixture);
        assert.equal(result.status, 1);
        assert.match(result.stderr, pattern);
        assert.equal(command(fixture, 'git', 'config', '--local', '--get', 'extensions.worktreeConfig').status, 1);
    };
    put('.git/fixture-global', '[core]\n\thooksPath = global-hooks\n');
    rejected(/core\.hooksPath/);
    assert.equal(readFileSync(path.join(cwd, '.git/fixture-global'), 'utf8'), '[core]\n\thooksPath = global-hooks\n');
    put('.git/fixture-global', '');
    git('config', '--local', 'core.hooksPath', 'custom');
    rejected(/core\.hooksPath/);
    assert.equal(git('config', '--local', '--get-all', 'core.hooksPath'), 'custom');
    git('config', '--local', '--unset', 'core.hooksPath');
    mkdirSync(path.join(cwd, '.git/hooks'), { recursive: true });
    put('.git/hooks/pre-commit', 'custom');
    rejected(/pre-commit/);
    assert.equal(readFileSync(path.join(cwd, '.git/hooks/pre-commit'), 'utf8'), 'custom');
    rmSync(path.join(cwd, '.git/hooks/pre-commit'));
    put('.git/config.worktree', '[core]\n\thooksPath = dormant\n');
    rejected(/config\.worktree/);
    rmSync(path.join(cwd, '.git/config.worktree'));
    git('config', '--local', 'core.worktree', cwd);
    rejected(/worktreeConfig/);
    git('config', '--local', '--unset', 'core.worktree');
    rmSync(path.join(cwd, '.githooks/pre-push'));
    rejected(/pre-push/);
});

function graphFixture(t, linked = false) {
    const fixture = repository(t);
    const { git, env } = fixture;
    git('config', 'user.name', 'Fixture');
    git('config', 'user.email', 'fixture@example.test');
    const cwd = linked ? path.join(fixture.cwd, '.git/linked worktree') : fixture.cwd;
    if (linked) {
        git('config', '--local', 'extensions.worktreeConfig', 'true');
        git('worktree', 'add', '-q', '--detach', cwd);
    }
    const installed = install({ cwd, env });
    assert.equal(installed.status, 0, installed.stderr);
    const gitDir = git('-C', cwd, 'rev-parse', '--absolute-git-dir');
    const bin = path.join(gitDir, 'bin');
    mkdirSync(bin);
    writeFileSync(path.join(bin, 'graphify'), [
        '#!/bin/sh',
        '[ "$*" = "update ." ] || exit 44',
        '[ -z "$GIT_DIR$GIT_INDEX_FILE$GIT_PREFIX$GIT_CONFIG_PARAMETERS$GRAPHIFY_OUT$GRAPHIFY_FORCE" ] || exit 45',
        'mkdir graphify-out/active || { touch graphify-out/overlap; exit 46; }',
        'git rev-parse HEAD >> graphify-out/runs',
        'i=0',
        'while [ -f graphify-out/hold ] && [ "$i" -lt 150 ]; do sleep 0.1; i=$((i+1)); done',
        'rmdir graphify-out/active',
        'exit "$GRAPHIFY_STATUS"',
    ].join('\n') + '\n');
    chmodSync(path.join(bin, 'graphify'), 0o755);
    const pathKey = Object.keys(env).find(key => key.toUpperCase() === 'PATH');
    const systemPath = env[pathKey].split(path.delimiter).filter(dir =>
        !['graphify', 'graphify.exe'].some(name => existsSync(path.join(dir, name))));
    env[pathKey] = [bin, ...systemPath].join(path.delimiter);
    env.GRAPHIFY_OUT = path.join(cwd, 'wrong');
    env.GRAPHIFY_FORCE = '1';
    env.GRAPHIFY_STATUS = '0';
    const put = (file, text) => writeFileSync(path.join(cwd, file), text);
    const commit = file => {
        mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
        put(file, 'change\n');
        git('-C', cwd, 'add', '--', file);
        const result = command({ cwd, env }, 'git', '-c', 'commit.gpgSign=false', 'commit', '-qm', file);
        assert.equal(result.status, 0, result.stderr);
        return result.stderr;
    };
    return { cwd, gitDir, commit, env, put, head: () => git('-C', cwd, 'rev-parse', 'HEAD') };
}

async function waitFor(check) {
    const deadline = Date.now() + 15000;
    while (!check()) {
        assert(Date.now() < deadline, 'Timed out waiting for ' + check);
        await delay(50);
    }
}

test('Windows Graphify checks the real worktree and index root', { skip: process.platform !== 'win32' }, async t => {
    const { cwd, gitDir, env, head, commit, put } = graphFixture(t);
    const alias = windowsAlias(cwd);
    const worker = command({ cwd: alias, env }, process.execPath, '.github/scripts/graphify-post-commit.mjs', '--update');
    assert.equal(worker.status, 0, worker.stderr);
    assert.equal(worker.stderr, '');
    const output = path.join(cwd, 'graphify-out');
    mkdirSync(output);
    put('graphify-out/graph.json', '{}');
    put('graphify-out/manifest.json', '{"a":{}}');
    put('graphify-out/.graphify_root', alias);
    assert.doesNotMatch(commit('src/code.ts'), /post-commit/);
    const runs = path.join(output, 'runs');
    await waitFor(() => existsSync(runs) && !existsSync(path.join(gitDir, 'graphify-post-commit.lock')));
    assert.equal(readFileSync(runs, 'utf8').trim(), head());
    put('graphify-out/.graphify_root', path.dirname(cwd));
    assert.match(commit('src/other.ts'), /Chỉ mục Graphify không thuộc worktree này/);
});

test('post-commit skips prose and evidence and never initializes or follows an external index', t => {
    const { cwd, commit, put } = graphFixture(t);
    for (const file of ['README.md', 'BotSalesAI_Frontend/evidence/archive/run.json',
        'botsales-kit/execution/frontend-evidence/FE001/run.json', 'botsales-kit/execution/backend-evidence/run.json']) {
        assert.doesNotMatch(commit(file), /graphify/i);
    }
    assert.match(commit('src/code.ts'), /graphify extract/);
    assert.match(commit('BotSalesAI_Backend/apps/evidence/api.ts'), /graphify extract/);
    assert.match(commit('botsales-kit/execution/frontend-plan/manifest.json'), /graphify extract/);
    const output = path.join(cwd, 'graphify-out');
    assert(!existsSync(output));
    const outside = path.join(cwd, '.git/outside');
    mkdirSync(outside);
    put('.git/outside/graph.json', '{}');
    put('.git/outside/manifest.json', '{"a":{}}');
    symlinkSync(outside, output, 'junction');
    assert.match(commit('botsales-kit/contracts/openapi.yaml'), /graphify/i);
    assert(!existsSync(path.join(outside, 'runs')));
});

test('post-commit locates the Graphify executable before moving to the checkout', async t => {
    const { cwd, gitDir, env, head, put } = graphFixture(t);
    const bundle = path.dirname(installedHooks({ cwd, env }));
    const pathKey = Object.keys(env).find(key => key.toUpperCase() === 'PATH');
    const trustedBin = path.relative(path.dirname(process.execPath), path.join(gitDir, 'bin')).split(path.sep).join('/');
    const systemPath = env[pathKey].split(path.delimiter).slice(1);
    if (process.platform === 'win32') {
        const gitTools = command({ cwd, env }, 'git', '--exec-path').stdout.trim();
        systemPath.push(path.resolve(gitTools, '../../../usr/bin'));
    }
    env[pathKey] = ['', trustedBin, ...systemPath].join(path.delimiter);
    mkdirSync(path.join(cwd, 'graphify-out'));
    put('graphify-out/graph.json', '{}');
    put('graphify-out/manifest.json', '{"a":{}}');
    delete env.GRAPHIFY_OUT;
    delete env.GRAPHIFY_FORCE;
    // Provide the relative PATH directly so Git for Windows cannot rewrite it in the parent shell.
    const result = command({ cwd: bundle, env }, process.execPath,
        path.join(bundle, '.github/scripts/graphify-post-commit.mjs'), '--worktree=' + cwd);
    assert.equal(result.status, 0, result.stderr);
    const log = path.join(gitDir, 'graphify-post-commit.log');
    await waitFor(() => existsSync(log) && !existsSync(path.join(gitDir, 'graphify-post-commit.lock')));
    assert.match(readFileSync(log, 'utf8'), / OK\n$/);
    assert.equal(readFileSync(path.join(cwd, 'graphify-out/runs'), 'utf8').trim(), head());
});

test('post-commit detaches in a linked worktree and catches commits made during an update', async t => {
    const { cwd, gitDir, head, commit, put, env } = graphFixture(t, true);
    const out = path.join(cwd, 'graphify-out');
    mkdirSync(out);
    put('graphify-out/graph.json', '{}');
    put('graphify-out/manifest.json', '{"a":{}}');
    put('graphify-out/hold', '');
    const log = path.join(gitDir, 'graphify-post-commit.log');
    const lock = path.join(gitDir, 'graphify-post-commit.lock');
    const calls = () => readFileSync(path.join(out, 'runs'), 'utf8').trim().split(/\r?\n/);
    commit('db/001.sql');
    const first = head();
    await waitFor(() => existsSync(path.join(out, 'runs')));
    assert(existsSync(path.join(out, 'active')));
    commit('src/code.test.mjs');
    const latest = head();
    rmSync(path.join(out, 'hold'));
    await waitFor(() => calls().length === 2 && !existsSync(lock));
    assert.deepEqual(calls(), [first, latest]);
    assert(!existsSync(path.join(out, 'overlap')));
    assert(!existsSync(path.join(cwd, 'wrong')));
    writeFileSync(lock, '');
    utimesSync(lock, 0, 0);
    env.GRAPHIFY_STATUS = '23';
    commit('.github/workflows/ci.yml');
    await waitFor(() => calls().length === 3 && !existsSync(lock));
    assert.match(readFileSync(log, 'utf8'), /23/);
    writeFileSync(lock, 'not a PID');
    utimesSync(lock, 0, 0);
    rmSync(path.join(gitDir, 'bin/graphify'));
    commit('botsales-kit/contracts/openapi.json');
    await waitFor(() => readFileSync(log, 'utf8').includes('exit 127') && !existsSync(lock));
    assert.equal(calls().length, 3);
});

test('pre-commit checks only the index, preserving whitespace and hygiene failures', t => {
    const fixture = repository(t);
    const { git, put, run } = fixture;
    const result = install(fixture);
    assert.equal(result.status, 0, result.stderr);
    put('source.txt', 'bad \n');
    git('add', 'source.txt');
    put('source.txt', 'good\n');
    assert.equal(run('pre-commit').status, 2);
    git('add', 'source.txt');
    put('source.txt', 'unstaged \n');
    put('.env.fixture', 'fixture\n');
    assert.equal(run('pre-commit').status, 0);
    git('add', '-f', '.env.fixture');
    const rejected = run('pre-commit');
    assert.equal(rejected.status, 1);
    assert.match(rejected.stdout + rejected.stderr, /environment-values/);
});

test('pre-push validates all updates, runs once for HEAD and propagates failure', t => {
    const fixture = repository(t);
    const { git, put, run, calls } = fixture;
    git('branch', 'old');
    git('-c', 'commit.gpgSign=false', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test',
        'commit', '--allow-empty', '-qm', 'topic');
    const head = git('rev-parse', 'HEAD');
    const result = install(fixture, head);
    assert.equal(result.status, 0, result.stderr);
    const zero = '0'.repeat(head.length);
    const update = 'refs/heads/topic ' + head + ' refs/heads/topic ' + zero + '\n';
    const deletion = '(delete) ' + zero + ' refs/heads/old ' + head + '\n';
    const push = (input, status = 0) => run('pre-push', input, status).status;
    assert.equal(push(''), 0);
    assert.equal(push(deletion), 0);
    assert.equal(push('refs/heads/old ' + git('rev-parse', 'old') + ' refs/heads/old ' + zero + '\n'), 1);
    for (const invalid of [update.replace(' refs/heads/topic ', ' refs/heads/main '), deletion.replace('/old', '/main'),
        update.replace(head, '1'.repeat(head.length)), update.replace(' refs/heads/topic ', ' refs/tags/v1 '),
        update.replace('/topic ', '/bad..ref '), update.replace('/topic ', '/old '), deletion.replace(zero, head),
        'malformed\n', update.trimEnd() + ' extra\n']) {
        assert.equal(push(update + invalid), 1, invalid);
    }
    assert.equal(calls(), '');
    assert.equal(push(update + deletion + 'HEAD ' + head + ' refs/heads/other ' + zero + '\n'), 0);
    assert.equal(calls(), 'x');
    assert.equal(push(update, 23), 23);
    put('source.txt', 'unstaged\n');
    assert.equal(push(update), 1);
    put('source.txt', 'base\n');
    put('new.txt', 'untracked\n');
    assert.equal(push(update), 1);
    git('add', 'new.txt');
    assert.equal(push(update), 1);
    assert.equal(push(deletion), 0);
    assert.equal(calls(), 'xx');
});

test('hook and repository tooling changes select hook and CI watcher tests once', () => {
    for (const file of ['.githooks/pre-push', '.githooks/post-commit', '.github/scripts/graphify-post-commit.mjs',
        '.github/scripts/install-git-hooks.mjs', '.github/scripts/watch-ci.test.mjs']) {
        const plan = buildPlan({ changes: [{ file, category: classifyPath(file) }] });
        const tests = plan.find(check => check.id === 'repository:tests')?.args ?? [];
        for (const name of ['git-hooks', 'watch-ci']) {
            assert.equal(tests.filter(arg => arg === '.github/scripts/' + name + '.test.mjs').length, 1, file);
        }
    }
});
