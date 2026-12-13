import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const root = resolve(import.meta.dirname, '../..');
const bytes = path => readFileSync(resolve(root, path));
const text = path => bytes(path).toString('utf8');
const json = path => JSON.parse(text(path));
const kit = path => json('botsales-kit/' + path);
const frontend = name => json('BotSalesAI_Frontend/packages/contracts/src/' + name + '.json');
const api = kit('contracts/openapi.json');

test('Kit release, API, FE plan and generated guide identify the same API', () => {
    const version = api.info.version;
    assert.equal(kit('release.json').versions.api, version);
    assert.equal(kit('execution/frontend-plan.json').sourceApiVersion, version);
    assert.equal(text('botsales-kit/contracts/openapi.yaml').match(/^info:\r?\n(?:  .+\r?\n)*?  version: (\S+)/m)?.[1], version);
    for (const file of ['execution/FRONTEND_PLAN_GUIDE.md', 'IMPLEMENTATION_PLAN.md']) {
        assert.equal(text('botsales-kit/' + file).match(/^\| contracts \| .*?API([\d.]+),/m)?.[1], version, file);
    }
});

test('OpenAPI operations correspond to the Kit index, FE client and BE scope', () => {
    const canonical = {};
    for (const [path, methods] of Object.entries(api.paths)) {
        for (const [verb, op] of Object.entries(methods)) {
            if (!/^(get|put|post|delete|options|head|patch|trace)$/.test(verb)) continue;
            assert.ok(op.operationId && !Object.hasOwn(canonical, op.operationId), verb + ' ' + path);
            canonical[op.operationId] = { method: verb.toUpperCase(), path };
        }
    }
    const index = kit('contracts/operation-index.json').operations;
    assert.equal(index.length, Object.keys(canonical).length);
    assert.deepEqual(Object.fromEntries(index.map(({ operationId, method, path }) =>
        [operationId, { method, path }])), canonical);
    assert.deepEqual(Object.fromEntries(Object.entries(frontend('operations')).map(([id, { method, path }]) =>
        [id, { method, path }])), canonical);
    const backend = json('BotSalesAI_Backend/api-scope.json').operations;
    assert.deepEqual(backend.map(op => op.id).sort(), Object.keys(canonical).sort());
});

test('frontend and project instructions follow the Kit route and permission catalogs', () => {
    const manifest = kit('contracts/route-manifest.json');
    assert.deepEqual(frontend('routes'), manifest);
    assert.deepEqual(frontend('permissions'), kit('contracts/permission-catalog.json'));
    const prompt = text('botsales-kit/PROJECT_BUILD_PROMPT_VI.txt');
    assert.ok(prompt.includes(manifest.routes.length + ' route của contracts/route-manifest.json'));
});

test('the distributed token sources and Universal rules match their owners, byte for byte', () => {
    const tokens = bytes('botsales-kit/design/tokens.json');
    assert.ok(tokens.equals(bytes('botsales-kit/prototype/src/tokens.json')), 'prototype tokens');
    assert.ok(tokens.equals(bytes('BotSalesAI_Frontend/packages/design-tokens/src/tokens.json')), 'FE tokens');
    const rules = bytes('botsales-kit/AI_RULES.md');
    assert.ok(rules.equals(bytes('BotSalesAI_Frontend/AI_RULES.md')), 'Universal rules');
    assert.equal(createHash('sha256').update(rules).digest('hex'), kit('execution/universal-source.json').sha256);
});
