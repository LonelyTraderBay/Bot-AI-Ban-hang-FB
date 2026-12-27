import { realpathSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { profiles, readAttemptJobs } from './require-success.mjs';

const repository = 'LonelyTraderBay/Bot-AI-Ban-hang-FB';
const workflows = ['frontend', 'backend', 'repository-hygiene'];
const validId = id => Number.isSafeInteger(id) && id > 0;
const complete = (payload, items) => Array.isArray(items) && items.length <= 100 && items.length === payload.total_count;

function inspectJobs(name, run, payload) {
    const jobs = payload?.jobs;
    const profile = profiles[name];
    const expected = new Set(profile ? [...profile.jobs, profile.gate] : ['verify backend (matrix and HTTP)']);
    const ids = new Set();
    if (!complete(payload, jobs)) return { detail: 'incomplete job list' };
    for (const job of jobs) {
        if (!validId(job?.id) || ids.has(job.id) || !expected.delete(job.name)
            || (job.steps != null && !Array.isArray(job.steps))
            || job.head_sha !== run.head_sha || job.run_id !== run.id || job.run_attempt !== run.run_attempt)
            return { detail: 'unexpected job or attempt' };
        ids.add(job.id);
    }

    const succeeded = jobs.filter(job => job.status === 'completed' && job.conclusion === 'success').length;
    const problems = [];
    for (const job of jobs) {
        const step = job.steps?.find(item => ['failure', 'timed_out'].includes(item?.conclusion));
        if (step || (job.status === 'completed' && job.conclusion !== 'success')) {
            const link = 'https://github.com/' + repository + '/actions/runs/' + run.id + '/job/' + job.id;
            problems.push([step ? 0 : 1, step?.completed_at || job.completed_at || '', [job.name, step?.name,
                step?.conclusion || job.conclusion, link].filter(Boolean).join(' | ')]);
        }
    }
    problems.sort(([a, timeA], [b, timeB]) => a - b || String(timeA).localeCompare(timeB));
    return { ok: !expected.size && succeeded === jobs.length && !problems.length,
        detail: succeeded + '/' + (jobs.length + expected.size) + ' jobs successful', problem: problems[0]?.[2] };
}

export async function watchCI([input, ...flags], env = process.env, {
    fetchImpl = fetch, log = console.log, now = () => performance.now(), sleep = delay,
} = {}) {
    if (!/^[a-f0-9]{40}$/i.test(input) || flags.some(flag => !['--main', '--watch'].includes(flag))
        || new Set(flags).size !== flags.length)
        throw new Error('Usage: node .github/scripts/watch-ci.mjs <40-hex-sha> [--main] [--watch]');
    const token = env.GITHUB_TOKEN || env.GH_TOKEN;
    if (!token || (env.GITHUB_REPOSITORY && env.GITHUB_REPOSITORY.toLowerCase() !== repository.toLowerCase()))
        throw new Error('Use a GitHub Actions read token for ' + repository + ' (GITHUB_TOKEN or GH_TOKEN).');
    const sha = input.toLowerCase(), main = flags.includes('--main'), event = main ? 'push' : 'pull_request';
    const query = new URLSearchParams({ head_sha: sha, event, per_page: '100' });
    if (main) query.set('branch', 'main');
    const deadline = now() + 3_600_000;
    const previous = new Map(), latest = new Map();
    const report = (key, message) => {
        if (previous.get(key) === message) return;
        previous.set(key, message);
        log(message.replaceAll(token, '[redacted]'));
    };
    async function request(url, options) {
        const response = await fetchImpl(url, { ...options, redirect: 'error',
            signal: AbortSignal.timeout(Math.max(1, Math.min(30_000, Math.ceil(deadline - now())))) });
        if (!response.ok || /rel\s*=\s*"?next\b/i.test(response.headers.get('link')))
            throw new Error('Incomplete Actions response (HTTP ' + response.status + ').');
        return response;
    }

    log(event + ' ' + sha);
    while (now() < deadline) {
        const response = await request('https://api.github.com/repos/' + repository + '/actions/runs?' + query, {
            headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2022-11-28' },
        }).catch(() => null);
        const payload = await response?.json().catch(() => null);
        const runs = payload?.workflow_runs;
        if (!complete(payload, runs) || runs.some(run => !validId(run?.id) || !validId(run.run_number)
            || !validId(run.run_attempt) || run.head_sha !== sha || run.event !== event || (main && run.head_branch !== 'main'))
            || new Set(runs.map(run => run.id)).size !== runs.length) {
            log('Invalid or incomplete Actions run list.');
            return 2;
        }

        const outcomes = await Promise.all(workflows.map(async name => {
            const [run, older] = runs.filter(item => item.path === '.github/workflows/' + name + '.yml')
                .sort((a, b) => b.run_number - a.run_number);
            if (!run) {
                report(name, name + ' awaiting a unique run');
                return 'pending';
            }
            const last = latest.get(name);
            if (run.name !== name || run.run_number === older?.run_number || (last && (
                run.run_number < last.run_number || (run.run_number === last.run_number
                    && (run.id !== last.id || run.run_attempt < last.run_attempt))))) {
                report(name, name + ' stale or ambiguous run');
                return 'incomplete';
            }
            latest.set(name, run);
            const runId = run.id, attempt = run.run_attempt;
            const jobs = await readAttemptJobs({ repository, runId, attempt, token }, request).catch(() => null);
            const { ok, detail, problem } = inspectJobs(name, run, jobs);
            const done = run.status === 'completed';
            const outcome = !done ? 'pending' : run.conclusion !== 'success' ? 'failed' : ok ? 'success' : 'incomplete';
            const key = name + ' run ' + runId + ' attempt ' + attempt;
            report(name, [key, done ? run.conclusion : run.status, detail].join(' | '));
            if (problem) report(key, key + ' | ' + problem);
            return outcome;
        }));
        const remaining = deadline - now();
        if (flags.includes('--watch') && outcomes.includes('pending') && remaining > 0) {
            await sleep(Math.min(30_000, remaining));
            continue;
        }
        log((remaining <= 0 ? 'Timeout' : 'CI') + ' | ' + workflows.map((name, i) => name + '=' + outcomes[i]).join(' '));
        if (outcomes.includes('failed')) return 1;
        return outcomes.every(outcome => outcome === 'success') && remaining > 0 ? 0 : 2;
    }
    log('Timeout waiting for all three Actions workflows.');
    return 2;
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
    try { process.exitCode = await watchCI(process.argv.slice(2)); }
    catch (error) {
        console.error(error.message);
        process.exitCode = 2;
    }
}
