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
    copyFileSync(new URL('./check-repository-hygiene.mjs', import.meta.url), path.join(cwd, '.github/scripts/check-repository-hygiene.mjs'));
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
    return { git, put, run, calls: () => readFileSync(path.join(cwd, '.git/calls'), 'utf8') };
}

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
    for (const file of ['.githooks/pre-push', '.github/scripts/watch-ci.test.mjs']) {
        const plan = buildPlan({ changes: [{ file, category: classifyPath(file) }] });
        const tests = plan.find(check => check.id === 'repository:tests')?.args ?? [];
        for (const name of ['git-hooks', 'watch-ci']) {
            assert.equal(tests.filter(arg => arg === '.github/scripts/' + name + '.test.mjs').length, 1, file);
        }
    }
});
