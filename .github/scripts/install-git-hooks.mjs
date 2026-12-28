import { execFileSync } from 'node:child_process';
import {
    accessSync, constants, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync,
    realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const hooks = ['pre-commit', 'post-commit', 'pre-push'];
const scripts = [
    '.github/scripts/check-repository-hygiene.mjs',
    '.github/scripts/graphify-post-commit.mjs',
    '.github/scripts/pre-push-check.mjs',
    '.github/scripts/pre-push-evidence.mjs',
    'BotSalesAI_Frontend/scripts/validate-ui-evidence.mjs',
    'botsales-kit/scripts/planning-fingerprints.mjs',
];
const files = new Set([...hooks.map(hook => '.githooks/' + hook), ...scripts]);
const gitOptions = { cwd: path.dirname(process.execPath), stdio: 'pipe' };

function gitBytes(...args) {
    return execFileSync('git', ['--no-replace-objects', '-C', root, ...args], gitOptions);
}

function git(...args) {
    return gitBytes(...args).toString('utf8').trimEnd();
}

function config(key, ...options) {
    try {
        return git('config', ...options, '--get-all', key);
    } catch (error) {
        if (error.status === 1) return null;
        throw error;
    }
}

function approvedFiles(sha) {
    const entries = new Map();
    for (const line of git('ls-tree', '-rz', sha, '--', '.githooks', ...scripts).split('\0').filter(Boolean)) {
        const match = /^(100644|100755) blob ([0-9a-f]+)\t(.+)$/.exec(line);
        if (!match || !files.has(match[3]) || (match[3].startsWith('.githooks/') && match[1] !== '100755')) {
            throw new Error('Tệp hook hoặc script không hợp lệ trong commit đã duyệt: ' + line);
        }
        entries.set(match[3], gitBytes('cat-file', 'blob', match[2]));
    }
    if (entries.size !== files.size) throw new Error('Commit đã duyệt thiếu hook hoặc script trong bộ cài.');
    entries.set('approved-head', Buffer.from(sha + '\n'));
    return entries;
}

function directory(file) {
    if (!lstatSync(file, { throwIfNoEntry: false })?.isDirectory()) {
        throw new Error('Thư mục Git hook không hợp lệ: ' + file);
    }
}

function validateSnapshot(location, entries) {
    const directories = new Set(['.']);
    for (const file of entries.keys()) {
        for (let dir = path.dirname(file); dir !== '.'; dir = path.dirname(dir)) directories.add(dir);
    }
    for (const dir of [...directories].sort()) directory(path.join(location, dir));
    for (const [file, contents] of entries) {
        const target = path.join(location, file);
        const info = lstatSync(target, { throwIfNoEntry: false });
        if (!info?.isFile() || info.nlink !== 1 || !readFileSync(target).equals(contents)) {
            throw new Error('Bộ hook đã cài không khớp với commit đã duyệt: ' + target);
        }
        if (file.startsWith('.githooks/')) accessSync(target, constants.X_OK);
    }
    if (readdirSync(path.join(location, '.githooks')).length !== hooks.length) {
        throw new Error('Thư mục hook đã cài có tệp ngoài bộ hook đã duyệt.');
    }
}

function writeSnapshot(location, entries) {
    if (!lstatSync(location, { throwIfNoEntry: false })) {
        const temporary = mkdtempSync(path.join(path.dirname(location), '.install-'));
        try {
            for (const [file, contents] of entries) {
                const target = path.join(temporary, file);
                mkdirSync(path.dirname(target), { recursive: true });
                writeFileSync(target, contents, { flag: 'wx', mode: file.startsWith('.githooks/') ? 0o755 : 0o644 });
            }
            validateSnapshot(temporary, entries);
            try {
                renameSync(temporary, location);
            } catch (error) {
                // Another installer may already have published this exact version.
                if (!lstatSync(location, { throwIfNoEntry: false })) throw error;
            }
        } finally {
            rmSync(temporary, { recursive: true, force: true });
        }
    }
    validateSnapshot(location, entries);
}

function install() {
    const checkout = realpathSync.native(root);
    if (['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_CONFIG', 'GIT_CONFIG_COUNT', 'GIT_CONFIG_PARAMETERS']
        .some(key => process.env[key] !== undefined)
        || realpathSync.native(git('rev-parse', '--show-toplevel')) !== checkout) {
        throw new Error('Không xác định được worktree riêng của bộ cài.');
    }
    const sha = git('rev-parse', '--verify', 'HEAD');
    if (process.argv.length !== 3 || process.argv[2] !== '--approve=' + sha) {
        throw new Error('Duyệt đúng SHA đầy đủ của HEAD rồi truyền --approve=<SHA-đã-duyệt>.');
    }

    const committedInstaller = gitBytes('cat-file', 'blob', sha + ':.github/scripts/install-git-hooks.mjs').toString('utf8');
    const currentInstaller = readFileSync(import.meta.filename, 'utf8');
    if (currentInstaller.replaceAll('\r\n', '\n') !== committedInstaller.replaceAll('\r\n', '\n')) {
        throw new Error('Bộ cài đang chạy không khớp với commit đã duyệt.');
    }

    const checkoutHooks = path.join(root, '.githooks');
    directory(checkoutHooks);
    for (const hook of hooks) {
        const file = path.join(checkoutHooks, hook);
        if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) throw new Error('Hook không hợp lệ: ' + hook);
        accessSync(file, constants.X_OK);
    }
    const extra = readdirSync(checkoutHooks).find(name => !hooks.includes(name));
    if (extra) throw new Error('Không tự bật hook ngoài danh sách: ' + extra);

    // --git-path hooks follows core.hooksPath, including on repeat installations.
    const common = git('rev-parse', '--path-format=absolute', '--git-common-dir');
    const defaults = path.join(common, 'hooks');
    const info = lstatSync(defaults, { throwIfNoEntry: false });
    if (info) {
        directory(defaults);
        for (const entry of readdirSync(defaults, { withFileTypes: true })) {
            if (entry.isFile() && (entry.name.endsWith('.sample') || entry.name === 'post-commit.graphify.disabled')) continue;
            throw new Error('Đã có hook riêng: ' + entry.name);
        }
    }

    const gitDir = realpathSync.native(git('rev-parse', '--absolute-git-dir'));
    const relativeGitDir = path.relative(checkout, gitDir);
    const insideCheckout = !path.isAbsolute(relativeGitDir) && relativeGitDir.split(path.sep)[0] !== '..';
    if (insideCheckout && relativeGitDir !== '.git') throw new Error('Vùng dữ liệu Git nằm trong checkout.');
    const settings = path.join(gitDir, 'config.worktree');
    const current = lstatSync(settings, { throwIfNoEntry: false });
    if (current && !current.isFile()) throw new Error('Đường dẫn config.worktree không hợp lệ.');

    // Without the extension, Git silently treats --worktree as --local.
    const enabled = config('extensions.worktreeConfig', '--local', '--bool');
    if (enabled !== 'true') {
        const worktrees = git('worktree', 'list', '--porcelain', '-z').split('\0\0').filter(Boolean);
        if (enabled !== null || worktrees.length !== 1 || config('core.worktree') !== null
            || config('core.bare', '--bool') === 'true' || current || !lstatSync(path.join(common, 'config')).isFile()) {
            throw new Error('Không tự chuyển cấu hình dùng chung. Kiểm tra extensions.worktreeConfig và config.worktree.');
        }
    }

    const managed = path.join(gitDir, 'botsales-hooks');
    const location = path.join(managed, sha);
    const entries = approvedFiles(sha);
    const configured = config('core.hooksPath', '--null', '--show-scope');
    if (configured !== null) {
        const [scope, value, end, ...others] = configured.split('\0');
        const custom = () => new Error('Đã có core.hooksPath. Giữ nguyên cấu hình hiện tại.');
        if (enabled !== 'true' || !current || scope !== 'worktree' || !value || end !== '' || others.length
            || config('core.hooksPath', '--file', settings, '--no-includes', '--null') !== value + '\0') throw custom();
        if (value !== '.githooks') {
            const oldHooks = path.normalize(value);
            const previous = path.dirname(oldHooks);
            const revision = path.basename(previous);
            if (!path.isAbsolute(value) || path.basename(oldHooks) !== '.githooks' || path.dirname(previous) !== managed
                || value !== oldHooks.split(path.sep).join('/') || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(revision)) {
                throw custom();
            }
            directory(managed);
            validateSnapshot(previous, revision === sha ? entries : approvedFiles(revision));
        }
    }

    if (!lstatSync(managed, { throwIfNoEntry: false })) {
        try {
            mkdirSync(managed);
        } catch (error) {
            if (error.code !== 'EEXIST') throw error;
        }
    }
    directory(managed);
    writeSnapshot(location, entries);
    if (git('rev-parse', '--verify', 'HEAD') !== sha
        || config('core.hooksPath', '--null', '--show-scope') !== configured) {
        throw new Error('HEAD hoặc cấu hình Git hook đã thay đổi trong lúc cài.');
    }
    if (enabled !== 'true') git('config', '--local', 'extensions.worktreeConfig', 'true');
    git('config', '--worktree', 'core.hooksPath', path.join(location, '.githooks').split(path.sep).join('/'));
    return sha;
}

try {
    const sha = install();
    console.log('Đã bật Git hook của ' + sha + ' riêng cho worktree ' + root);
} catch (error) {
    console.error('Không cài được Git hook. ' + error.message);
    process.exitCode = 1;
}
