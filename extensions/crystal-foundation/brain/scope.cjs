'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execFileAsync = promisify(execFile);

const hash = (data) => createHash('sha256').update(data).digest('hex');
const canonical = (p) => fs.realpathSync.native(p);
const normalize = (p) => p.split(path.sep).join('/');
const MAX_FILE = 512 * 1024;
const MAX_FILES = 25000;
const denied =
  /(^|\/)(?:\.git|\.mcp\.json|mcp_config\.json|\.hg|\.svn|\.godot|\.crystal-local|\.agents?|\.claude|\.ssh|\.aws|\.vscode|\.npmrc|\.netrc|\.venv|\.cache|\.orca-memory|\.workflow_v3|node_modules|target|vendor|out|dist|coverage|__pycache__|graphify-out)(\/|$)|(^|[./_-])(?:env|secrets?|passwords?|passwd|credentials?|private[_-]?key|auth|tokens?|id_rsa|id_ed25519|keystore)([./_-]|$)|\.(?:pem|key|crt|pfx|p12|der|jks|kdbx|lock|map|sqlite|db)$|(?:package-lock|pnpm-lock|yarn.lock)|\.min\./i;
const secret =
  /-----BEGIN [A-Z ]*PRIVATE KEY|(?:\b(?:sk-[\w-]{12,}|gh[pousr]_\w{12,}|github_pat_\w+|AKIA[A-Z0-9]{16}|AIza[\w-]{30,}|xox[baprs]-[\w-]+|eyJ[\w-]{12,}\.[\w-]{10,}))|:\/\/[^\s/]+:[^\s/]+@|\bBearer\s+[a-z0-9._-]{8,}|(?:password|passwd|api[_-]?key|secret|auth[_-]?token|access[_-]?key|token|credential)["']?\s*[:=]\s*["'_\w-]{4,}/i;
function gitEnv() {
  const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
  for (const k of Object.keys(env))
    if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|OBJECT_DIRECTORY)$/i.test(k)) delete env[k];
  return env;
}
function git(root, args, optional = false) {
  const res = spawnSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', root, ...args], {
    encoding: 'utf8',
    windowsHide: true,
    env: gitEnv(),
    timeout: 20000,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (res.error) throw Error('Git unavailable or repository limit exceeded');
  if (res.status !== 0) {
    if (optional) return null;
    throw Error('Git inventory unavailable');
  }
  return res.stdout;
}
async function gitAsync(root, args, optional = false) {
  try {
    const { stdout } = await execFileAsync(
      'git',
      ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', root, ...args],
      { encoding: 'utf8', windowsHide: true, env: gitEnv(), timeout: 20000, maxBuffer: 16 * 1024 * 1024 },
    );
    return stdout;
  } catch (err) {
    if (typeof err?.code === 'number') {
      if (optional) return null;
      throw Error('Git inventory unavailable');
    }
    throw Error('Git unavailable or repository limit exceeded');
  }
}
function identity(root) {
  if (canonical(root) !== root) throw Error('Workspace root moved');
  const dir = git(root, ['rev-parse', '--absolute-git-dir'], true)?.trim();
  if (!dir) {
    for (let at = root; ; at = path.dirname(at)) {
      if (fs.existsSync(path.join(at, '.git'))) throw Error('Cannot establish repository identity');
      if (at === path.dirname(at)) break;
    }
    return { key: hash(root), branch: 'folder', revision: null, repo: false };
  }
  const branch = git(root, ['symbolic-ref', '--quiet', 'HEAD'], true)?.trim();
  const revision = git(root, ['rev-parse', '--verify', 'HEAD'], true)?.trim() || null;
  if (!branch && !revision) throw Error('Unknown Git state');
  const ref = branch || 'detached:' + revision;
  const gitDir = canonical(dir);
  const repoId = String(fs.statSync(gitDir, { bigint: true }).ino);
  return {
    head: path.join(gitDir, 'HEAD'),
    repoId,
    key: hash(JSON.stringify([root, gitDir, repoId, ref])),
    branch: ref,
    revision,
    repo: true,
  };
}
function sameScope(root, id) {
  if (canonical(root) !== root) return false;
  if (!id.repo) return identity(root).key === id.key;
  // HEAD changes on checkout, including a detached checkout. Avoid spawning Git on each read.
  if (!fs.existsSync(id.head) || canonical(id.head) !== id.head || fs.statSync(id.head).size > 4096)
    return false;
  if (String(fs.statSync(path.dirname(id.head), { bigint: true }).ino) !== id.repoId) return false;
  const current = fs.readFileSync(id.head, 'utf8').trim();
  return current === (id.branch.startsWith('detached:') ? id.revision : 'ref: ' + id.branch);
}
function allowed(p, patterns = []) {
  if (
    typeof p !== 'string' ||
    !p ||
    p.length > 500 ||
    /[\\:\x00-\x1f]/.test(p) ||
    p.split('/').some((x) => !x || x === '.' || x === '..' || /[. ]$/.test(x)) ||
    denied.test(p) ||
    secret.test(p)
  )
    return false;
  const test = p.toLowerCase();
  return !patterns.some((pattern) => {
    const glob = pattern.toLowerCase().replaceAll('\\', '/').replace(/\/$/, '');
    return (
      test === glob ||
      test.startsWith(glob + '/') ||
      path.matchesGlob(test, glob) ||
      path.matchesGlob(test, '**/' + glob) ||
      path.matchesGlob(test, glob + '/**')
    );
  });
}
function safeFile(root, p, patterns, maxFile = MAX_FILE) {
  if (!allowed(p, patterns)) return;
  const full = path.join(root, p);
  try {
    const st = fs.lstatSync(full, { bigint: true });
    if (!st.isFile() || st.nlink !== 1n || st.size > maxFile || canonical(full) !== full) return;
    return { full, stamp: [st.ino, st.size, st.mtimeNs, st.ctimeNs].join(':') };
  } catch (e) {
    if (['ENOENT', 'ENOTDIR', 'ELOOP'].includes(e.code)) return;
    throw e;
  }
}
function read(root, p, info, patterns, maxFile = MAX_FILE) {
  const fd = fs.openSync(info.full, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const st = fs.fstatSync(fd, { bigint: true });
    if (
      !st.isFile() ||
      st.nlink !== 1n ||
      [st.ino, st.size, st.mtimeNs, st.ctimeNs].join(':') !== info.stamp ||
      safeFile(root, p, patterns, maxFile)?.stamp !== info.stamp
    )
      throw Error('File changed during scan');
    const buf = Buffer.alloc(Number(st.size));
    if (fs.readSync(fd, buf) !== buf.length || safeFile(root, p, patterns, maxFile)?.stamp !== info.stamp)
      throw Error('Unstable file');
    return buf.toString('utf8');
  } finally {
    fs.closeSync(fd);
  }
}
function ignoredPath(root, id, file, storage) {
  const opts = id.repo ? [] : ['--git-dir=' + path.join(storage, 'ignore.git'), '--work-tree=' + root];
  const result = spawnSync(
    'git',
    [
      '--no-optional-locks',
      '-c',
      'core.fsmonitor=false',
      '-C',
      root,
      ...opts,
      'check-ignore',
      '--no-index',
      '-q',
      '--',
      file,
    ],
    { windowsHide: true, timeout: 5000 },
  );
  return result.status !== 1;
}
function sourcePath(file) {
  return /\.(?:[cm]?[jt]sx?|py|gd|tscn|godot|lua[u]?|mdx?|rst|jsonc?|ya?ml|toml|ps1|css|html|go|rs|java|cs|ino|pde|c|cc|cpp|cxx|h|hpp|hh|hxx|sh|sql|txt)$|(^|\/)(Dockerfile|Makefile|README|LICENSE|platformio\.ini|library\.properties)$/i.test(
    file,
  );
}
function inventory(root, id, patterns, storage) {
  // Even a plain folder uses Git's ignore engine, with a private empty gitdir.
  let opts = [];
  if (!id.repo) {
    const empty = path.join(storage, 'ignore.git');
    if (!fs.existsSync(path.join(empty, 'HEAD'))) git(storage, ['init', '--bare', '--template=', empty]);
    opts = ['--git-dir=' + empty, '--work-tree=' + root];
  }
  const list = (...args) =>
    git(root, [...opts, 'ls-files', '-z', '--exclude-standard', ...args])
      .split('\0')
      .filter(Boolean);
  const ignored = new Set(id.repo ? list('-ci') : []);
  const files = new Set();
  for (const p of list('-co')) {
    if (!ignored.has(p) && allowed(p, patterns) && sourcePath(p)) files.add(p);
    if (files.size > MAX_FILES) throw Error('Too many files. Configure exclusions.');
  }
  return files;
}
async function identityAsync(root) {
  if (canonical(root) !== root) throw Error('Workspace root moved');
  const dir = (await gitAsync(root, ['rev-parse', '--absolute-git-dir'], true))?.trim();
  if (!dir) {
    for (let at = root; ; at = path.dirname(at)) {
      if (fs.existsSync(path.join(at, '.git'))) throw Error('Cannot establish repository identity');
      if (at === path.dirname(at)) break;
    }
    return { key: hash(root), branch: 'folder', revision: null, repo: false };
  }
  const branch = (await gitAsync(root, ['symbolic-ref', '--quiet', 'HEAD'], true))?.trim();
  const revision = (await gitAsync(root, ['rev-parse', '--verify', 'HEAD'], true))?.trim() || null;
  if (!branch && !revision) throw Error('Unknown Git state');
  const ref = branch || 'detached:' + revision;
  const gitDir = canonical(dir);
  const repoId = String(fs.statSync(gitDir, { bigint: true }).ino);
  return {
    head: path.join(gitDir, 'HEAD'),
    repoId,
    key: hash(JSON.stringify([root, gitDir, repoId, ref])),
    branch: ref,
    revision,
    repo: true,
  };
}
async function ignoredPathAsync(root, id, file, storage) {
  const opts = id.repo ? [] : ['--git-dir=' + path.join(storage, 'ignore.git'), '--work-tree=' + root];
  try {
    await execFileAsync(
      'git',
      ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', root, ...opts, 'check-ignore', '--no-index', '-q', '--', file],
      { windowsHide: true, env: gitEnv(), timeout: 5000 },
    );
    return true;
  } catch (err) {
    return err?.code !== 1;
  }
}
async function inventoryAsync(root, id, patterns, storage) {
  let opts = [];
  if (!id.repo) {
    const empty = path.join(storage, 'ignore.git');
    if (!fs.existsSync(path.join(empty, 'HEAD'))) await gitAsync(storage, ['init', '--bare', '--template=', empty]);
    opts = ['--git-dir=' + empty, '--work-tree=' + root];
  }
  const list = async (...args) =>
    (await gitAsync(root, [...opts, 'ls-files', '-z', '--exclude-standard', ...args]))
      .split('\0')
      .filter(Boolean);
  const ignored = new Set(id.repo ? await list('-ci') : []);
  const files = new Set();
  for (const p of await list('-co')) {
    if (!ignored.has(p) && allowed(p, patterns) && sourcePath(p)) files.add(p);
    if (files.size > MAX_FILES) throw Error('Too many files. Configure exclusions.');
  }
  return files;
}
module.exports = {
  sourcePath,
  ignoredPath,
  ignoredPathAsync,
  sameScope,
  hash,
  canonical,
  normalize,
  identity,
  identityAsync,
  allowed,
  safeFile,
  read,
  inventory,
  inventoryAsync,
  secret,
};
