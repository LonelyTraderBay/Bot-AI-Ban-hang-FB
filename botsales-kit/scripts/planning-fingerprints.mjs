import { createHash } from 'node:crypto';

export const planningInputs = ['execution/frontend-plan.json', 'execution/FRONTEND_PLAN_GUIDE.md', 'scripts/progress.mjs'];
const [plan, guide] = planningInputs;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function readRecord(entry, readBytes) {
    const path = 'execution/frontend-plan-migrations/' + entry.id + '.json';
    if (entry.path !== path) throw new Error('Invalid migration path for ' + path);
    const bytes = readBytes(path);
    if (sha(bytes) !== entry.sha256) throw new Error('Changed migration record ' + path);
    const record = JSON.parse(bytes);
    if (record.id !== entry.id || record.fromPlanSha256 !== entry.fromPlanSha256 ||
        record.toPlanSha256 !== entry.toPlanSha256 || !record.planningFingerprints) {
        throw new Error('Ledger mismatch for ' + path);
    }
    return record;
}

function matchesApiGuide(bytes, pair) {
    return sha(bytes.toString('utf8').replace('API2.6.1', 'API2.0.0')) === pair.before;
}

function checkApiAlignment(previous, current, readBytes, applying) {
    if (applying && sha(readBytes('scripts/planning-fingerprints.mjs')) !== current.validatorSha256) {
        throw new Error('FEPLAN-005 validator fingerprint mismatch');
    }
    const change = current.changes?.[0];
    if (!Array.isArray(current.changes) || current.changes.length !== 1 ||
        change?.type !== 'source_api_version' || change.from !== '2.0.0' || change.to !== '2.6.1') {
        throw new Error('FEPLAN-005 only updates sourceApiVersion from 2.0.0 to 2.6.1');
    }
    const api = readBytes('contracts/openapi.json');
    // Later contract edits invalidate receipts that actually cite OpenAPI.
    if ((applying && sha(api) !== current.openApiSha256) || JSON.parse(api).info?.version !== change.to ||
        JSON.parse(readBytes('release.json')).versions?.api !== change.to) {
        throw new Error('FEPLAN-005 OpenAPI fingerprint or release API version mismatch');
    }
    for (const record of [previous, current]) {
        const inputs = record.planningFingerprints;
        if (Object.keys(inputs).length !== planningInputs.length ||
            inputs[plan]?.before !== record.fromPlanSha256 || inputs[plan]?.after !== record.toPlanSha256) {
            throw new Error(record.id + ' planning inputs do not match the registered migration');
        }
    }
    for (const name of planningInputs) {
        const prior = previous.planningFingerprints[name];
        const pair = current.planningFingerprints[name];
        if (!/^[a-f0-9]{64}$/.test(prior?.before) || !/^[a-f0-9]{64}$/.test(pair?.before) ||
            !/^[a-f0-9]{64}$/.test(pair.after) || prior.after !== pair.before || pair.before === pair.after) {
            throw new Error('FEPLAN-004 → FEPLAN-005 fingerprint mismatch for ' + name);
        }
        // After adoption, resolve each non-plan input against its own receipt.
        if (!applying && name !== plan) continue;
        const bytes = readBytes(name);
        if (sha(bytes) !== pair.after) throw new Error('FEPLAN-005 fingerprint mismatch for ' + name);
        // Reversing the single approved edit must recover the exact previous bytes.
        if (name === plan) {
            const original = bytes.toString('utf8').replace(/"sourceApiVersion"(\s*:\s*)"2\.6\.1"/, '"sourceApiVersion"$1"2.0.0"');
            if (JSON.parse(bytes).sourceApiVersion !== change.to || sha(original) !== pair.before) {
                throw new Error('FEPLAN-005 unexpected change outside sourceApiVersion');
            }
        }
        if (name === guide && !matchesApiGuide(bytes, pair)) {
            throw new Error('FEPLAN-005 unexpected change in ' + guide);
        }
    }
}

// Both callers check the registered receipt digest before using this exception.
export function planningCarry(ledger, readBytes, pending) {
    const records = (ledger.migrations ?? []).filter(entry => ['FEPLAN-004', 'FEPLAN-005'].includes(entry.id));
    if (!records.length && !pending) return () => false;
    if (records[0]?.id !== 'FEPLAN-004' || records.at(-1).toPlanSha256 !== ledger.planSha256 ||
        records.length > 2 || (records[1] && (records[1].id !== 'FEPLAN-005' || pending))) {
        throw new Error('Invalid FEPLAN-004 → FEPLAN-005 ledger chain');
    }
    const previous = readRecord(records[0], readBytes);
    const current = pending ?? (records[1] && readRecord(records[1], readBytes));
    if (current) checkApiAlignment(previous, current, readBytes, Boolean(pending));
    return (name, expected, actual) => {
        if (!planningInputs.includes(name)) return false;
        const prior = previous.planningFingerprints[name];
        const latest = current?.planningFingerprints[name] ?? prior;
        if (latest?.after !== actual || (latest.before !== expected && prior.before !== expected)) return false;
        return !current || name !== guide || matchesApiGuide(readBytes(guide), latest);
    };
}
