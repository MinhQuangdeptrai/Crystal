'use strict';

const { open } = require('node:fs/promises');
const { realpathSync } = require('node:fs');
const path = require('node:path');
const { action, createPage, escape } = require('./home.cjs');
const { identity } = require('./brain/scope.cjs');

const maxRead = 262144;
const providers = {
  claude: { title: 'Claude Code', metrics: 'Model, quota, reset, tokens, duration and cost', url: 'https://code.claude.com/docs/en/commands' },
  antigravity: { title: 'Antigravity', metrics: 'Model, quota, reset, tokens, duration and cost', url: 'https://antigravity.google/docs/cli/commands/usage/' },
  vilao: { title: 'Vilao Gateway', metrics: 'Wallet balance, usage history, tokens and cost', url: 'https://vilao.ai/docs/api-explorer' },
};
const validScope = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

function parseEvents(text, fromMiddle = false, now = Date.now()) {
  const lines = text.split('\n');
  if (fromMiddle) lines.shift();
  if (lines.at(-1) !== '') lines.pop();
  return lines.flatMap((line) => {
    if (!line || line.length > 1024) return [];
    try {
      const event = JSON.parse(line);
      if (!['claude', 'antigravity'].includes(event?.agent) || event.mode !== 'mcp' ||
          !['retrieved', 'empty'].includes(event.status) || !validScope(event.scope) ||
          !Number.isSafeInteger(event.at) || event.at < 0 || event.at > now ||
          !Number.isSafeInteger(event.bytes) || event.bytes < 0 || event.bytes > maxRead) return [];
      return [{
        agent: event.agent, at: event.at, scope: event.scope, bytes: event.bytes,
        windowId: typeof event.windowId === 'string' &&
          /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(event.windowId) ? event.windowId : undefined,
      }];
    } catch {
      return [];
    }
  });
}

async function readEvents(file) {
  let handle;
  try {
    handle = await open(file, 'r');
    const stat = await handle.stat();
    if (!stat.isFile()) throw Error('Expected a local events file');
    const start = Math.max(0, stat.size - maxRead);
    const buffer = Buffer.alloc(stat.size - start);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, start);
    return parseEvents(buffer.subarray(0, bytesRead).toString('utf8'), start !== 0);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  } finally {
    await handle?.close();
  }
}

function aggregate(events, { windowId, scope } = {}) {
  const totals = { calls: 0, bytes: 0 };
  const days = new Map();
  for (const event of events) {
    if ((windowId && event.windowId !== windowId) || (scope && event.scope !== scope)) continue;
    const day = new Date(event.at).toISOString().slice(0, 10);
    const key = day + ':' + event.agent;
    const row = days.get(key) || { day, agent: event.agent, calls: 0, bytes: 0 };
    row.calls++;
    row.bytes += event.bytes;
    days.set(key, row);
    totals.calls++;
    totals.bytes += event.bytes;
  }
  return {
    ...totals,
    rows: [...days.values()].sort((a, b) => b.day.localeCompare(a.day) || a.agent.localeCompare(b.agent)).slice(0, 14),
  };
}

const number = (value) => value.toLocaleString();
const time = (value) => new Date(value).toLocaleString();
function renderUsage({ refreshed, failed, history, current, project, threshold, currentWindow }) {
  const cards = Object.entries(providers).map(([key, provider]) => `
    <article class="card">
      <div class="card-heading"><h3>${provider.title}</h3><span class="state">Connection not reported</span></div>
      <p>${provider.metrics}</p>
      <p class="unavailable">Unavailable in Crystal · Last provider refresh unavailable</p>
      ${action(key, 'Provider usage guide', 'subtle')}
    </article>`).join('');
  const body = history.rows.map(({ day, agent, calls, bytes }) => `
    <tr><td>${day}</td><td>${providers[agent].title}</td><td>${number(calls)}</td><td>${number(bytes)}</td></tr>`).join('');
  return `
    <header class="usage-header"><div><h1>Usage</h1>
      <p>Provider reporting and local Crystal context activity.</p></div>
      ${action('refresh', 'Refresh local activity', 'primary')}</header>
    <section aria-labelledby="provider-heading"><h2 id="provider-heading">Providers</h2><div class="cards">${cards}</div></section>
    <section aria-labelledby="local-heading">
      <h2 id="local-heading">Crystal MCP activity</h2>
      <div class="card">
        <p>${failed ? 'Local activity unavailable.' : refreshed ? 'Last local refresh · ' + escape(time(refreshed)) : 'Waiting for local refresh.'}</p>
        <div class="actions usage-filters">
          ${action('windowFilter', currentWindow ? 'Show retained history' : 'Show this Crystal window')}
          ${action('projectFilter', 'Filter by project')}
          ${action('alerts', 'Configure local alert', 'subtle')}
        </div>
        <p class="filter-scope">${currentWindow ? 'This Crystal window' : 'Retained history'} · ${escape(project || 'All recorded project scopes')}</p>
        ${failed ? '' : `<div class="totals">
          <div><strong>${number(history.calls)}</strong><span>Completed local MCP calls</span></div>
          <div><strong>${number(history.bytes)}</strong><span>Context response bytes</span></div>
        </div>`}
        ${!failed && threshold && current >= threshold ? `<p role="status" class="usage-alert">Local alert · ${number(current)} calls reached the ${number(threshold)}-call threshold for this Crystal window.</p>` : ''}
        <p>Source: Crystal Brain’s bounded event log. Context bytes measure local responses. Provider tokens, costs and agent-session usage are unavailable here.</p>
      </div>
    </section>
    <section aria-labelledby="history-heading">
      <h2 id="history-heading">Recent local history</h2>
      ${body ? `<div class="table-scroll" tabindex="0" aria-label="Recent local usage table">
        <table><thead><tr><th scope="col">UTC day</th><th scope="col">Agent</th><th scope="col">Calls</th><th scope="col">Bytes</th></tr></thead>
        <tbody>${body}</tbody></table></div>` : `<p>${failed ? 'History could not be read.' : 'No completed MCP calls in this selection.'}</p>`}
    </section>`;
}

function install(context, windowId) {
  const vscode = require('vscode');
  const { commands, window, workspace } = vscode;
  const change = new vscode.EventEmitter();
  const file = path.join(context.globalStorageUri.fsPath, 'brain-events.jsonl');
  let refreshed;
  let events = [];
  let failed = false;
  let busy = false;
  let currentWindow = true;
  let project;
  let scope;
  const threshold = () => workspace.getConfiguration('crystal.usage').get('mcpAlertCalls', 0);

  async function refresh() {
    if (busy) return;
    busy = true;
    try {
      events = await readEvents(file);
      refreshed = Date.now();
      failed = false;
    } catch {
      events = [];
      failed = true;
    } finally {
      busy = false;
      dashboard.update();
      change.fire();
    }
  }
  async function projectFilter() {
    const folders = workspace.isTrusted ? (workspace.workspaceFolders || []).filter((folder) => folder.uri.scheme === 'file') : [];
    const choice = await window.showQuickPick([
      { label: 'All recorded project scopes' },
      ...folders.map((folder) => ({ label: folder.name, folder })),
    ], { title: 'Filter by project', placeHolder: 'A project filter uses the current branch or worktree scope' });
    if (!choice) return;
    try {
      scope = choice.folder && identity(realpathSync.native(choice.folder.uri.fsPath)).key;
      project = choice.folder?.name;
      dashboard.update();
    } catch {
      window.showWarningMessage('Crystal could not identify the current project scope.');
    }
  }
  const dashboard = createPage(context, {
    id: 'crystal.usage',
    title: 'Crystal Usage',
    render: renderUsage,
    actions: () => ({
      refreshed, failed, project, currentWindow,
      history: aggregate(events, { windowId: currentWindow ? windowId : undefined, scope }),
      current: aggregate(events, { windowId }).calls,
      threshold: threshold(),
      commands: new Map([
        ['refresh', refresh],
        ['windowFilter', () => {
          currentWindow = !currentWindow;
          dashboard.update();
        }],
        ['projectFilter', projectFilter],
        ['alerts', () => commands.executeCommand('workbench.action.openSettings', '@id:crystal.usage.mcpAlertCalls')],
        ...Object.entries(providers).map(([key, provider]) => [key, () => vscode.env.openExternal(vscode.Uri.parse(provider.url))]),
      ]),
    }),
  });
  context.subscriptions.push(
    change,
    commands.registerCommand('crystal.workspace.usage', async () => {
      dashboard.open();
      await refresh();
    }),
    workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('crystal.usage.mcpAlertCalls')) dashboard.update();
    }),
    workspace.onDidChangeWorkspaceFolders(() => {
      scope = undefined;
      project = undefined;
      dashboard.update();
    }),
  );
  return {
    onChange: change.event,
    summary() {
      if (failed) return 'Local activity unavailable';
      if (!refreshed) return 'Provider metrics unavailable';
      const n = aggregate(events, { windowId }).calls;
      return number(n) + (n === 1 ? ' local call' : ' local calls');
    },
  };
}

module.exports = { aggregate, install, parseEvents, readEvents, renderUsage };
