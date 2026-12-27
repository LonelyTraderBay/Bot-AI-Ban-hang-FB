import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildPlan, classifyPath } from './pre-push-check.mjs';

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
    for (const hook of ['pre-commit', 'pre-push']) {
        const file = path.join(cwd, '.githooks', hook);
        copyFileSync(new URL('../../.githooks/' + hook, import.meta.url), file);
        chmodSync(file, 0o755);
    }
    for (const script of ['check-repository-hygiene.mjs', 'install-git-hooks.mjs']) {
        copyFileSync(new URL('./' + script, import.meta.url), path.join(cwd, '.github/scripts', script));
    }
    put('.github/scripts/pre-push-check.mjs', [
        "import { appendFileSync } from 'node:fs';",
        "appendFileSync('.git/calls', 'x');",
        'if (process.env.GIT_DIR || process.env.GIT_INDEX_FILE) process.exit(9);',
        'process.exitCode = Number(process.env.CHECK_STATUS);',
    ].join('\n'));
    put('.git/calls', '');
    put('source.txt', 'base\n');
    git('add', '-f', '.');
    git('-c', 'commit.gpgSign=false', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '-qm', 'base');
    const run = (name, input = '', checkStatus = 0) => {
        put('.git/hook-input', input);
        const result = spawnSync('git', ['-c', 'core.hooksPath=.githooks', 'hook', 'run', '--to-stdin=.git/hook-input', name], {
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

const install = fixture => command(fixture, process.execPath, '.github/scripts/install-git-hooks.mjs');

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
        assert.equal(git('config', '--worktree', '--get-all', 'core.hooksPath'), '.githooks');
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
});

test('installer checks a fresh clone and refuses extra hooks even on a repeated run', t => {
    const { git, cwd, env } = repository(t);
    const clone = { cwd: path.join(cwd, '.git/clone'), env };
    git('clone', '-q', '--no-local', '.', clone.cwd);
    const result = install(clone);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(git('-C', clone.cwd, 'config', '--worktree', '--get-all', 'core.hooksPath'), '.githooks');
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
    assert.equal(git('-C', linked.cwd, 'config', '--worktree', '--get-all', 'core.hooksPath'), '.githooks');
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

test('pre-commit checks only the index, preserving whitespace and hygiene failures', t => {
    const { git, put, run } = repository(t);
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
    const { git, put, run, calls } = repository(t);
    git('branch', 'old');
    git('-c', 'commit.gpgSign=false', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test',
        'commit', '--allow-empty', '-qm', 'topic');
    const head = git('rev-parse', 'HEAD');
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
    for (const file of ['.githooks/pre-push', '.github/scripts/install-git-hooks.mjs', '.github/scripts/watch-ci.test.mjs']) {
        const plan = buildPlan({ changes: [{ file, category: classifyPath(file) }] });
        const tests = plan.find(check => check.id === 'repository:tests')?.args ?? [];
        for (const name of ['git-hooks', 'watch-ci']) {
            assert.equal(tests.filter(arg => arg === '.github/scripts/' + name + '.test.mjs').length, 1, file);
        }
    }
});
