'use strict';

const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { pathToFileURL } = require('node:url');
const { createHash } = require('node:crypto');
const { existsSync } = require('node:fs');

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const projectKey = (dir) => createHash('sha256').update(path.resolve(dir).toLowerCase()).digest('hex');
const label = (value) =>
  String(value ?? '')
    .replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .trim()
    .slice(0, 160);
const tools = {
  claude: path.join(require('node:os').homedir(), '.local/bin/claude.exe'),
  antigravity: path.join(process.env.LOCALAPPDATA || require('node:os').homedir(), 'agy/bin/agy.exe'),
};
function sdk() {
  return import(
    pathToFileURL(path.join(__dirname, 'node_modules/@anthropic-ai/claude-agent-sdk/sdk.mjs')).href
  );
}
async function claude(dir, api) {
  api ||= await sdk();
  const rows = await api.listSessions({ dir, includeWorktrees: false });
  return rows
    .filter((s) => !s.archived && uuid.test(s.sessionId) && s.cwd && projectKey(s.cwd) === projectKey(dir))
    .map((s) => ({
      id: s.sessionId,
      provider: 'claude',
      title: label(s.customTitle || s.summary) || 'Untitled',
      time: s.lastModified,
      project: projectKey(dir),
    }));
}

// agy does not print a project column. Never infer it from text or current directory.
function parseList(output) {
  const lines = output.split(/\r?\n/);
  if (!lines.some((line) => /^ID\s+SIZE\s+MODIFIED\s+STATUS\s+TITLE\s*$/.test(line)))
    throw Error('Unrecognized Antigravity list');
  const rows = new Map();
  for (const line of lines) {
    const m = /^(\S+)\s+[\d.]+\s+[a-z]+\s+(\d{4}-\d\d-\d\d \d\d:\d\d)\s+(active|idle)\s+(.*)$/i.exec(line);
    if (!m || !uuid.test(m[1]) || !Number.isFinite(Date.parse(m[2]))) continue;
    rows.set(m[1], {
      id: m[1],
      provider: 'antigravity',
      time: Date.parse(m[2]),
      busy: m[3] === 'active',
      title: label(m[4]) || 'Untitled',
    });
  }
  if (!rows.size && lines.some((line) => uuid.test(line.split(/\s/)[0]))) throw Error('Unsupported columns');
  return [...rows.values()];
}
async function gravity() {
  const { stdout } = await promisify(execFile)(
    tools.antigravity,
    ['conversations', 'list', '--limit', '0', '--sort', 'age'],
    { windowsHide: true, timeout: 8000, maxBuffer: 4 * 1024 * 1024, cwd: path.dirname(tools.antigravity) },
  );
  return parseList(stdout);
}
function resumeOptions(row, dir) {
  if (!uuid.test(row.id) || row.project !== projectKey(dir) || !Object.hasOwn(tools, row.provider))
    throw Error('Invalid session');
  const shellPath = tools[row.provider];
  if (!existsSync(shellPath)) return;
  return {
    shellPath,
    shellArgs: [row.provider === 'claude' ? '--resume' : '--conversation', row.id],
    cwd: dir,
    name: (row.provider === 'claude' ? 'Claude Code' : 'Antigravity') + ' · ' + row.title.slice(0, 50),
    isTransient: true,
  };
}
module.exports = { claude, gravity, parseList, resumeOptions, projectKey, sdk, label };
