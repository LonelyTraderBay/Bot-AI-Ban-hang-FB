import assert from 'node:assert/strict';
import test from 'node:test';
import { profiles } from './require-success.mjs';
import { watchCI } from './watch-ci.mjs';

const sha = 'ab'.repeat(20);
const base = 'https://api.github.com/repos/LonelyTraderBay/Bot-AI-Ban-hang-FB/actions/runs';
const env = { GH_TOKEN: 'private-key-for-tests' };

function snapshot() {
    const runs = ['frontend', 'backend', 'repository-hygiene'].map((name, index) => ({
        name, path: '.github/workflows/' + name + '.yml', id: index + 10, run_attempt: index + 1, run_number: 42,
        head_sha: sha, head_branch: 'feature', event: 'pull_request', status: 'completed', conclusion: 'success',
    }));
    const attempts = {};
    for (const run of runs) {
        const profile = profiles[run.name];
        const names = profile ? [...profile.jobs, profile.gate] : ['verify backend (matrix and HTTP)'];
        attempts[run.id] = { total_count: names.length, jobs: names.map((name, i) => ({
            name, id: run.id * 100 + i, run_id: run.id, run_attempt: run.run_attempt,
            head_sha: sha, status: 'completed', conclusion: 'success',
        })) };
    }
    return { runs: { total_count: runs.length, workflow_runs: runs }, attempts };
}

async function check(snapshots, flags = [], credentials = env) {
    const lines = [], requests = [], polls = [];
    let time = 0;
    const exitCode = await watchCI([sha, ...flags], credentials, {
        log: line => lines.push(line), now: () => time, sleep: async ms => { time += ms; polls.push(lines.length); },
        fetchImpl: async (url, options) => {
            const state = snapshots[Math.min(polls.length, snapshots.length - 1)];
            const route = String(url).slice(base.length);
            requests.push({ url: String(url), options });
            const jobPath = route.match(/^\/(\d+)\/attempts\/(\d+)\/jobs\?per_page=100$/);
            if (jobPath) return Response.json(state.attempts[jobPath[1]]);
            return Response.json(state.runs, state.http);
        },
    });
    assert.ok(!lines.join(' ').includes(env.GH_TOKEN));
    return { lines, polls, time, requests, exitCode };
}

test('reads three exact PR attempts over GET only and requires every producer and gate', async () => {
    const { exitCode, requests, lines } = await check([snapshot()]);
    assert.equal(exitCode, 0);
    assert.equal(requests.length, 4);
    for (const { url, options } of requests) {
        assert.ok(url.startsWith(base));
        assert.equal(options.method ?? 'GET', 'GET');
        assert.equal(options.redirect, 'error');
        assert.equal(options.headers.Authorization, 'Bearer ' + env.GH_TOKEN);
    }
    const query = new URL(requests[0].url).searchParams;
    assert.equal(query.get('head_sha'), sha);
    assert.equal(query.get('event'), 'pull_request');
    assert.equal(query.get('per_page'), '100');
    for (const run of snapshot().runs.workflow_runs) {
        assert.ok(requests.some(({ url }) => url === base + '/' + run.id + '/attempts/' + run.run_attempt + '/jobs?per_page=100'));
        assert.ok(lines.some(line => line.includes(run.name) && line.includes('success')));
    }
});

test('main requires push to main for the exact SHA and supports GITHUB_TOKEN', async () => {
    const main = snapshot();
    for (const run of main.runs.workflow_runs) Object.assign(run, { event: 'push', head_branch: 'main' });
    const result = await check([main], ['--main'], { GITHUB_TOKEN: env.GH_TOKEN });
    assert.equal(result.exitCode, 0);
    assert.equal(new URL(result.requests[0].url).searchParams.get('event'), 'push');
    assert.equal(new URL(result.requests[0].url).searchParams.get('branch'), 'main');
    main.runs.workflow_runs[0].head_branch = 'feature';
    assert.notEqual((await check([main], ['--main'])).exitCode, 0);
    assert.notEqual((await check([main])).exitCode, 0);
});

test('reports a failing step during execution, suppresses unchanged polls and waits through cancellation', async () => {
    const early = snapshot();
    const active = { status: 'in_progress', conclusion: null };
    Object.assign(early.runs.workflow_runs[0], active);
    Object.assign(early.runs.workflow_runs[1], active);
    Object.assign(early.attempts[10].jobs[0], active, {
        steps: [{ name: 'Compile', conclusion: 'success' }, { name: 'First failed step', conclusion: 'failure' }],
    });
    const failed = snapshot();
    failed.runs.workflow_runs[0].conclusion = 'failure';
    failed.attempts[10].jobs[0].conclusion = 'failure';
    Object.assign(failed.runs.workflow_runs[1], active);
    const last = structuredClone(failed);
    Object.assign(last.runs.workflow_runs[1], { status: 'completed', conclusion: 'cancelled' });
    last.attempts[11].jobs[0].conclusion = 'cancelled';
    const result = await check([early, early, failed, last], ['--watch']);
    assert.equal(result.exitCode, 1);
    assert.equal(result.time, 90_000);
    assert.equal(result.polls[0], result.polls[1]);
    const initial = result.lines.slice(0, result.polls[0]).join('\n');
    assert.match(initial, /First failed step/);
    assert.match(initial, /https:\/\/github\.com\/LonelyTraderBay\/Bot-AI-Ban-hang-FB\/actions\/runs\/10\/job\/1000/);
    assert.match(result.lines.join('\n'), /cancelled/);
});

test('a retry replaces the whole attempt and ignores an older cancelled run', async () => {
    const first = snapshot();
    Object.assign(first.runs.workflow_runs[0], { status: 'in_progress', conclusion: null });
    first.attempts[10].jobs[0].conclusion = 'failure';
    const retry = snapshot();
    retry.runs.workflow_runs[0].run_attempt++;
    for (const job of retry.attempts[10].jobs) job.run_attempt++;
    retry.runs.workflow_runs.unshift({ ...retry.runs.workflow_runs[0], id: 9, run_number: 41, conclusion: 'cancelled' });
    retry.runs.total_count++;
    const result = await check([first, retry], ['--watch']);
    assert.equal(result.exitCode, 0);
    assert.ok(result.requests.some(r => r.url.includes('/10/attempts/2/jobs')));
    retry.attempts[10].jobs[0].run_attempt--;
    assert.notEqual((await check([retry])).exitCode, 0);
});

test('a stale result cannot replace a newer attempt or run seen during this watch', async () => {
    const active = snapshot();
    Object.assign(active.runs.workflow_runs[0], { status: 'queued', conclusion: null, run_attempt: 2 });
    active.attempts[10] = { total_count: 0, jobs: [] };
    assert.notEqual((await check([active, snapshot()], ['--watch'])).exitCode, 0);
    active.runs.workflow_runs[0].run_number++;
    assert.notEqual((await check([active, snapshot()], ['--watch'])).exitCode, 0);
});

test('failed or timed-out steps contradict a successful job and workflow', async () => {
    for (const conclusion of ['failure', 'timed_out']) {
        const state = snapshot();
        state.attempts[11].jobs[0].steps = [{ name: 'Verify HTTP', conclusion }];
        assert.equal((await check([state])).exitCode, 2, conclusion);
    }
});

test('incomplete, mismatched or unsuccessful inventories never pass', async () => {
    for (const mutate of [
        state => state.runs.total_count++,
        state => { state.http = { headers: { Link: '<https://api.github.com/more>; rel="next"' } }; },
        state => { state.runs = { total_count: 0, workflow_runs: [] }; },
        state => { state.runs.workflow_runs[0].head_sha = '0'.repeat(40); },
        state => { state.runs.workflow_runs[0].event = 'workflow_dispatch'; },
        state => { state.runs.workflow_runs[0].path = '.github/workflows/other.yml'; },
        state => { state.runs.workflow_runs[0].name = 'backend'; },
        state => { state.runs.workflow_runs[1].id = 10; },
        state => { state.runs.workflow_runs[2].conclusion = 'cancelled'; },
        state => { state.attempts[12].jobs[0].run_id++; },
        state => { state.attempts[11].jobs[0].head_sha = 'f'.repeat(40); },
        state => { state.attempts[11].jobs[0].name = 'unexpected'; },
        state => { state.attempts[11].jobs[0].steps = {}; },
        state => { state.attempts[10].jobs[1].id = state.attempts[10].jobs[0].id; },
        state => { state.attempts[10].jobs[2].name = state.attempts[10].jobs[0].name; },
        state => { state.attempts[11] = { total_count: 0, jobs: [] }; },
        state => state.attempts[10].total_count++,
        state => { state.attempts[10].jobs.pop(); state.attempts[10].total_count--; },
        state => { state.attempts[10].jobs.at(-1).conclusion = 'skipped'; },
        state => { state.attempts[12].jobs.at(-1).conclusion = 'neutral'; },
        state => { state.attempts[11].jobs[0].conclusion = 'failure'; },
        state => { state.attempts[10].jobs[0].status = 'in_progress'; },
        state => { state.http = { status: 403 }; },
    ]) {
        const state = snapshot();
        mutate(state);
        assert.notEqual((await check([state])).exitCode, 0, String(mutate));
    }
});

test('one-shot and bounded watch return incomplete while awaiting registration', async () => {
    const empty = { runs: { total_count: 0, workflow_runs: [] } };
    assert.equal((await check([empty])).exitCode, 2);
    const result = await check([empty], ['--watch']);
    assert.equal(result.exitCode, 2);
    assert.equal(result.time, 3_600_000);
    assert.equal(result.requests.length, 120);
    assert.ok(result.lines.length < 8);
    assert.equal((await check([empty, snapshot()], ['--watch'])).exitCode, 0);
});

test('invalid inputs, missing token or another repository never trigger a request', async () => {
    let calls = 0;
    for (const [args, vars] of [[['abc'], env], [[sha, '--wrong'], env], [[sha], {}],
        [[sha], { ...env, GITHUB_REPOSITORY: 'another/repo' }]]) {
        await assert.rejects(watchCI(args, vars, { fetchImpl: () => { calls++; } }));
    }
    assert.equal(calls, 0);
});
