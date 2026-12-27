import { execFileSync } from 'node:child_process';
import { accessSync, constants, lstatSync, readdirSync, realpathSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');

function git(...args) {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' }).trimEnd();
}

function config(key, ...options) {
    try {
        return git('config', ...options, '--get-all', key);
    } catch (error) {
        if (error.status === 1) return null;
        throw error;
    }
}

function install() {
    if (['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_CONFIG'].some(key => process.env[key] !== undefined)
        || realpathSync.native(git('rev-parse', '--show-toplevel')) !== realpathSync.native(root)) {
        throw new Error('Không xác định được worktree riêng của bộ cài.');
    }
    const hooks = ['pre-commit', 'post-commit', 'pre-push'];
    const directory = path.join(root, '.githooks');
    if (!lstatSync(directory).isDirectory()) throw new Error('.githooks phải là thư mục trong worktree.');
    for (const hook of hooks) {
        const file = path.join(directory, hook);
        if (!lstatSync(file).isFile()) throw new Error('Hook không hợp lệ: ' + hook);
        accessSync(file, constants.X_OK);
    }
    for (const script of ['check-repository-hygiene.mjs', 'graphify-post-commit.mjs', 'pre-push-check.mjs']) {
        const file = path.join(import.meta.dirname, script);
        if (!lstatSync(file).isFile()) throw new Error('Thiếu tệp kiểm tra: ' + script);
        accessSync(file, constants.R_OK);
    }

    const extra = readdirSync(directory).find(name => !hooks.includes(name));
    if (extra) throw new Error('Không tự bật hook ngoài danh sách: ' + extra);
    // --git-path hooks follows core.hooksPath, including on repeat installations.
    const common = git('rev-parse', '--path-format=absolute', '--git-common-dir');
    const defaults = path.join(common, 'hooks');
    const info = lstatSync(defaults, { throwIfNoEntry: false });
    if (info) {
        if (!info.isDirectory()) throw new Error('Thư mục hook mặc định không hợp lệ.');
        for (const entry of readdirSync(defaults, { withFileTypes: true })) {
            if (entry.isFile() && (entry.name.endsWith('.sample') || entry.name === 'post-commit.graphify.disabled')) continue;
            throw new Error('Đã có hook riêng: ' + entry.name);
        }
    }
    const configured = config('core.hooksPath', '--null', '--show-scope');
    if (configured === 'worktree\0.githooks\0') return;
    if (configured !== null) throw new Error('Đã có core.hooksPath. Giữ nguyên cấu hình hiện tại.');

    // Without the extension, Git silently treats --worktree as --local.
    const enabled = config('extensions.worktreeConfig', '--local', '--bool');
    const settings = path.join(git('rev-parse', '--absolute-git-dir'), 'config.worktree');
    const current = lstatSync(settings, { throwIfNoEntry: false });
    if (current && !current.isFile()) throw new Error('Đường dẫn config.worktree không hợp lệ.');
    if (enabled !== 'true') {
        const worktrees = git('worktree', 'list', '--porcelain', '-z').split('\0\0').filter(Boolean);
        if (enabled !== null || worktrees.length !== 1 || config('core.worktree') !== null
            || config('core.bare', '--bool') === 'true' || current || !lstatSync(path.join(common, 'config')).isFile()) {
            throw new Error('Không tự chuyển cấu hình dùng chung. Kiểm tra extensions.worktreeConfig và config.worktree.');
        }
        git('config', '--local', 'extensions.worktreeConfig', 'true');
    }
    git('config', '--worktree', 'core.hooksPath', '.githooks');
}

try {
    install();
    console.log('Đã bật .githooks riêng cho worktree ' + root);
} catch (error) {
    console.error('Không cài được Git hook. ' + error.message);
    process.exitCode = 1;
}
