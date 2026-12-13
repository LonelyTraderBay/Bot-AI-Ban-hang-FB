import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path, { posix } from 'node:path';
import { parseIndex } from './check-repository-hygiene.mjs';

const archive = /(?:^|\/)(?:evidence|frontend-evidence|reference)\//;

// The repository uses single-line Markdown links, images and reference definitions.
function* destinations(markdown) {
    let fence;
    for (const [index, line] of markdown.split(/\r?\n/).entries()) {
        const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
        if (fence) {
            if (marker?.[1].startsWith(fence) && !marker[2].trim()) fence = undefined;
            continue;
        }
        if (marker) {
            fence = marker[1];
            continue;
        }
        const prose = line.replace(/(`+).*?\1/g, '');
        const links = /(?:\[[^\]]*\]\(\s*|^ {0,3}\[[^\]]+\]:\s*)(?:<([^>]+)>|((?:[^\s()\\]|\\.|\([^()]*\))+))/g;
        for (const match of prose.matchAll(links)) {
            const target = match[1] ?? match[2];
            if (!/^(?:[a-z][a-z0-9+.-]*:|\/\/|[?#])/i.test(target)) yield { line: index + 1, target };
        }
    }
}

function resolveTarget(file, target) {
    const pathname = target.split(/[?#]/, 1)[0].replace(/\\([()])/g, '$1');
    try {
        const decoded = decodeURIComponent(pathname);
        return decoded.startsWith('/') ? posix.join('.', decoded) : posix.join(posix.dirname(file), decoded);
    } catch {
        return null;
    }
}

export function inspectDocumentLinks(files, read) {
    // Git uses case-sensitive, slash-separated paths even on Windows.
    const targets = new Set([...files, '.', './']);
    for (const file of files) {
        for (let dir = posix.dirname(file); !targets.has(dir); dir = posix.dirname(dir)) {
            targets.add(dir);
            targets.add(dir + '/');
        }
    }
    const violations = [];
    let documents = 0;
    let links = 0;
    for (const file of files) {
        if (!/\.(?:md|markdown)$/i.test(file) || archive.test(file)) continue;
        documents++;
        for (const { line, target } of destinations(read(file))) {
            links++;
            if (!targets.has(resolveTarget(file, target))) violations.push({ path: file, line, target });
        }
    }
    return { status: violations.length ? 'FAIL' : 'PASS', documents, links, violations };
}

if (import.meta.main) {
    const root = path.resolve(import.meta.dirname, '../..');
    const index = execFileSync('git', ['ls-files', '--stage', '-z'], {
        cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
    });
    const files = parseIndex(index).filter(entry => entry.mode.startsWith('100')).map(entry => entry.path);
    const result = inspectDocumentLinks(files, file => readFileSync(path.join(root, file), 'utf8'));
    console.log(JSON.stringify(result, null, 2));
    if (result.status !== 'PASS') process.exitCode = 1;
}
