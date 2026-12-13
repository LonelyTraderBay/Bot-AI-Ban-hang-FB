import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectDocumentLinks } from './check-document-links.mjs';

function inspect(markdown) {
    const source = 'frontend/docs/audit.md';
    const paths = [
        source, 'kit/Guide.md', 'kit/Anh (1).png', 'kit/hash#tag.md',
        'frontend/evidence/REPORT.md', 'kit/execution/frontend-evidence/FE001/log.md',
        'kit/reference/original.md',
    ];
    return inspectDocumentLinks(paths, file => {
        if (file === source) return markdown;
        assert.ok(['kit/Guide.md', 'kit/hash#tag.md'].includes(file), 'Unexpected source: ' + file);
        return '';
    });
}

test('checks tracked file and directory links from the source location, including archived targets', () => {
    const result = inspect([
        '[guide](../../kit/Guide.md?view=raw#overview "Title") [kit](../../kit/)',
        '![figure](../../kit/Anh%20(1).png) [hash](../../kit/hash%23tag.md)',
        '[report](../evidence/REPORT.md) [root](../../) [guide](/kit/Guide.md)',
        '[receipt]: ../../kit/execution/frontend-evidence/FE001/',
        '[copy](<../../kit/reference/original.md>) [image](<../../kit/Anh (1).png>)',
    ].join('\r\n'));
    assert.deepEqual(result, { status: 'PASS', documents: 3, links: 10, violations: [] });
});

test('rejects moved targets, case drift, absent directories, escapes and invalid encoding', () => {
    const targets = ['../kit/Guide.md', '../../kit/guide.md#x', '../../Kit/', '../absent/',
        '../../../kit/Guide.md', 'bad%2.md', '../../kit/Guide.md/'];
    const result = inspect(targets.map(target => '[link](' + target + ')').join('\n'));
    assert.equal(result.status, 'FAIL');
    assert.deepEqual(result.violations, targets.map((target, index) => ({
        path: 'frontend/docs/audit.md', line: index + 1, target,
    })));
});

test('skips code, external destinations and same-page fragments without hiding nearby paths', () => {
    const result = inspect([
        '[web](https://example.org) [cdn](//example.org) [mail](mailto:contact@example.org)',
        '[heading](#details) [query](?raw=true)',
        '~~~md', '[example](missing.md)', '~~~',
        '````', '```', '[example](missing.md)', '````',
        '`[example](missing.md)` [guide](../../kit/Guide.md)',
        '[broken]: no-such-guide.md',
    ].join('\n'));
    assert.equal(result.links, 2);
    assert.deepEqual(result.violations, [{ path: 'frontend/docs/audit.md', line: 11, target: 'no-such-guide.md' }]);
});
