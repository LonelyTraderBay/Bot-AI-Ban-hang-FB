import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
    existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, rmdirSync, writeFileSync,
} from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const worktree = args[0]?.startsWith('--worktree=') ? args.shift().slice('--worktree='.length) : undefined;
const root = realpathSync.native(worktree ?? path.resolve(import.meta.dirname, '../..'));
const toolDir = path.dirname(process.execPath);
const git = (...args) => execFileSync('git', ['--no-replace-objects', '-C', root, ...args],
    { cwd: toolDir, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
const [checkout, gitDir, head] = git('rev-parse', '--show-toplevel', '--absolute-git-dir', 'HEAD').trimEnd().split('\n');
const state = path.join(gitDir, 'graphify-post-commit');
const lock = state + '.lock';
const pending = state + '.pending';
const output = path.join(root, 'graphify-out');
const manifest = output + '/manifest.json';

function affectsGraph(file) {
    // apps/evidence can be a real workspace package. Kit keeps nested evidence archives.
    const [area, directory] = file.split('/', 2);
    const section = ['BotSalesAI_Frontend', 'BotSalesAI_Backend'].includes(area) ? directory : file;
    if (/(^|\/)(evidence|frontend-evidence|backend-evidence)(\/|$)/.test(section)) return false;
    return /\.(?:[cm]?[jt]sx?|py|ps1|cmd|sh|sql|prisma|jsonc?|ya?ml|toml|css|html|webmanifest|env\.example)$/i.test(file)
        || /(?:^|\/)(?:\.gitignore|\.graphifyignore|\.gitattributes|\.node-version|\.nvmrc|\.npmrc|Dockerfile|Caddyfile|requirements[^/]*\.txt)$/.test(file)
        || file.startsWith('.githooks/');
}

function checkIndex() {
    const info = lstatSync(output, { throwIfNoEntry: false });
    if (info && !info.isDirectory()) throw new Error('graphify-out phải là thư mục trong worktree.');
    if (![output + '/graph.json', manifest].every(file => lstatSync(file, { throwIfNoEntry: false })?.isFile())) {
        throw new Error('Kiểm tra chỉ mục tại graphify-out/. Nếu chưa có, chạy graphify extract . --code-only.');
    }
    const marker = output + '/.graphify_root';
    if (readdirSync(output, { withFileTypes: true }).some(entry => entry.isSymbolicLink())
        || (existsSync(marker) && realpathSync.native(readFileSync(marker, 'utf8').trim()) !== root)) {
        throw new Error('Chỉ mục Graphify không thuộc worktree này.');
    }
}

function log(message) {
    writeFileSync(state + '.log', new Date().toISOString() + ' ' + message.slice(0, 500) + '\n');
}

function update() {
    checkIndex();
    // Without a readable manifest the CLI falls back to a full extraction.
    const files = JSON.parse(readFileSync(manifest, 'utf8'));
    if (!files || typeof files !== 'object' || Array.isArray(files) || !Object.keys(files).length) {
        throw new Error('Manifest Graphify không hợp lệ.');
    }
    const sha = git('rev-parse', 'HEAD').trim();
    const directory = root.split(path.sep).join('/');
    const command = [
        'executable=$(command -v graphify) || exit 127',
        'case "$executable" in /*|[a-zA-Z]:/*) ;; *) executable="$(pwd -P)/$executable";; esac',
        'cd -- "$1" && exec "$executable" update .',
    ].join('\n');
    const env = { ...process.env };
    const pathKey = process.platform === 'win32' ? Object.keys(env).find(key => key.toUpperCase() === 'PATH') : 'PATH';
    if (pathKey && env[pathKey] !== undefined) {
        env[pathKey] = env[pathKey].split(path.delimiter)
            .filter(dir => dir && (process.platform !== 'win32' || path.isAbsolute(dir) || !/^[a-z]:/i.test(dir)))
            .map(dir => path.resolve(toolDir, dir)).join(path.delimiter);
    }
    const result = spawnSync('sh', ['-c', command, 'graphify', directory], {
        cwd: toolDir, env, encoding: 'utf8', stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true, timeout: 300_000,
    });
    const error = result.error?.message ?? result.stderr?.trim().split('\n').at(-1) ?? '';
    log(sha + ' graphify update . ' + (result.status === 0 ? 'OK' : 'exit ' + result.status + ' ' + error));
}

function hasOwner() {
    const info = lstatSync(lock, { throwIfNoEntry: false });
    if (!info) return false;
    try {
        const pid = readFileSync(lock, 'utf8').trim();
        if (/^[1-9]\d*$/.test(pid) && Number(pid) <= 0x7fffffff) {
            process.kill(Number(pid), 0);
            return true;
        }
        // Creation and writing the PID are separate operations.
        if (Date.now() - info.mtimeMs < 30_000) return true;
    } catch (error) {
        if (error.code === 'ENOENT') return false;
        if (error.code !== 'ESRCH') throw error;
    }
    if (lstatSync(lock, { throwIfNoEntry: false })?.ino === info.ino) rmSync(lock, { force: true });
    return false;
}

function drain() {
    // Enqueue before competing for the lock. Recheck after release to cover a
    // commit arriving between the last update and the unlock.
    while (existsSync(pending)) {
        try {
            writeFileSync(lock, String(process.pid), { flag: 'wx' });
        } catch (error) {
            if (error.code !== 'EEXIST') throw error;
            if (hasOwner()) return;
            continue;
        }
        try {
            if (!existsSync(pending)) return;
            rmdirSync(pending);
            try {
                update();
            } catch (error) {
                log(error.message);
            }
        } finally {
            rmSync(lock);
        }
    }
}

try {
    if (realpathSync.native(checkout) !== root || (worktree === undefined && realpathSync.native('.') !== root)) {
        throw new Error('Sai worktree Graphify.');
    }
    if (args[0] === '--update') {
        drain();
    } else {
        const changed = git('diff-tree', '--root', '--diff-merges=first-parent', '--no-renames',
            '--no-commit-id', '-r', '--name-only', '-z', head);
        if (changed.split('\0').some(affectsGraph)) {
            checkIndex();
            mkdirSync(pending, { recursive: true });
            const worker = spawn(process.execPath, [import.meta.filename, '--worktree=' + root, '--update'], {
                cwd: toolDir, detached: true, stdio: 'ignore', windowsHide: true,
            });
            worker.on('error', error => log(error.message));
            worker.unref();
        }
    }
} catch (error) {
    console.error('post-commit: ' + error.message);
}
