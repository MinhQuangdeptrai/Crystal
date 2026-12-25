'use strict';
const path = require('node:path');
const fs = require('node:fs/promises');
const { randomBytes } = require('node:crypto');
const catalog = require('./catalog.cjs');
const { projectKey } = catalog;

function install(context, agents, agentState, openAgent, register, visibility, checkpoint = async () => {}) {
  const v = require('vscode');
  const { window: w, workspace: ws, Uri } = v;
  const run = (...args) => v.commands.executeCommand(...args);
  const state = context.globalState;
  const prefix = 'sidebar.project.';
  const link = (id) => 'sidebar.gravity.' + id;
  const terminals = new Map();
  const own = (...items) => context.subscriptions.push(...items);
  const local = () => ws.isTrusted && !v.env.remoteName;
  const folders = () =>
    !local()
      ? []
      : (ws.workspaceFolders || []).filter((f) => f.uri.scheme === 'file').map((f) => f.uri.fsPath);
  const current = (dir) => folders().length === 1 && projectKey(folders()[0]) === projectKey(dir);
  const warn = (message) => w.showWarningMessage(message);
  // Only the user's toggle for this local window can select an edit mode.
  // Never restore it from workspace files, persisted intents or agent arguments.
  let editFolder;
  let home;
  const autoFor = (dir) => current(dir) && editFolder === projectKey(dir);
  const editBar = w.createStatusBarItem('crystal.autoEdits', v.StatusBarAlignment.Left, 98.5);
  editBar.name = 'Crystal CLI edit mode';
  editBar.command = 'crystal.workspace.toggleAutoEdits';
  function displayMode() {
    home?.update();
    editBar.text = editFolder ? '$(check) Auto Edits · CLI On' : '$(edit) Auto Edits · CLI Off';
    editBar.tooltip =
      'Toggle automatic file edits and deletions for new Claude Code and Antigravity CLI processes in this folder. Running sessions keep their mode. Shell and tools may still ask.';
    editBar.backgroundColor = editFolder ? new v.ThemeColor('statusBarItem.warningBackground') : undefined;
    editBar.show();
  }
  own(
    editBar,
    ws.onDidChangeWorkspaceFolders(() => {
      editFolder = undefined;
      displayMode();
    }),
  );
  displayMode();
  register('toggleAutoEdits', () => {
    if (editFolder) {
      editFolder = undefined;
      displayMode();
      return;
    }
    const [dir] = folders();
    if (!dir || !current(dir)) return warn('Open one trusted local project to select Auto Edits.');
    if (!Object.keys(agents).filter(key => !agents[key].managed).every((key) => catalog.cliOptions(key, dir, true)))
      return warn('Both official CLI programs are required.');
    editFolder = projectKey(dir);
    displayMode();
  });
  let view,
    projects = [],
    rows = [],
    issues = [],
    epoch = 0,
    timer;
  function publish() {
    if (!view?.visible) return;
    const terminal = [...terminals].find(([, t]) => t === w.activeTerminal);
    const active =
      terminal && w.tabGroups.activeTabGroup.activeTab?.input instanceof v.TabInputTerminal
        ? terminal[0]
        : undefined;
    view.webview.postMessage({ latest: checkpoint.latest?.(), projects, rows, issues, active, trusted: local() });
  }
  if (checkpoint.onChange) own(checkpoint.onChange(publish));
  async function refresh() {
    const ticket = ++epoch;
    const next = [],
      sessions = [],
      problems = [];
    if (local()) {
      const dirs = folders();
      for (const dir of dirs) {
        const key = prefix + projectKey(dir);
        if (!state.get(key)) await state.update(key, dir);
      }
      const known = [
        ...new Set([
          ...dirs,
          ...state
            .keys()
            .filter((k) => k.startsWith(prefix))
            .map((k) => state.get(k))
            .filter((dir) => typeof dir === 'string' && path.isAbsolute(dir)),
        ]),
      ];
      for (const dir of known) {
        const id = projectKey(dir);
        if (next.some((p) => p.id === id)) continue;
        const project = { id, dir, name: path.basename(dir) || dir, current: current(dir) };
        next.push(project);
        try {
          if (!(await fs.stat(dir)).isDirectory()) throw Error();
        } catch {
          project.missing = true;
          continue;
        }
        try {
          sessions.push(...(await catalog.claude(dir)));
        } catch {
          problems.push('Claude history unavailable for ' + project.name);
        }
        if (ticket !== epoch) return;
      }
      if (state.keys().some((k) => k.startsWith('sidebar.gravity.'))) {
        try {
          for (const row of await catalog.gravity()) {
            const binding = state.get(link(row.id));
            if (binding && next.some((p) => p.id === binding.project))
              sessions.push({ ...row, project: binding.project, title: binding.alias || row.title });
          }
        } catch {
          problems.push('Antigravity CLI history unavailable');
        }
      }
    }
    if (ticket !== epoch) return;
    projects = next;
    rows = sessions.sort((a, b) => b.time - a.time);
    issues = problems;
    publish();
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => refresh().catch(() => warn('Could not refresh conversation history.')), 350);
  }
  async function chooseProject() {
    const choice = await w.showQuickPick(
      [
        ...projects
          .filter((p) => !p.missing)
          .map((p) => ({
            label: p.name,
            description: p.dir,
            dir: p.dir,
          })),
        { label: '$(folder-opened) Select and trust folder…' },
      ],
      { title: 'New conversation · Project' },
    );
    if (!choice) return;
    return choice.dir || (await folder('select'));
  }
  async function folder(purpose = 'open') {
    try {
      return await run('crystal.pickTrustedProject', purpose);
    } catch {
      warn('Could not trust this folder. Select a local project folder or use File > Open Folder for Restricted Mode.');
    }
  }
  async function start() {
    if (home) return home.panel.reveal();
    const media = Uri.joinPath(context.extensionUri, 'sidebar');
    const fonts = Uri.file(path.join(v.env.appRoot, 'out', 'media'));
    const panel = w.createWebviewPanel('crystal.start', 'New chat', v.ViewColumn.Active, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [media, fonts],
    });
    const web = panel.webview;
    let dir = folders().length === 1 ? folders()[0] : undefined;
    let busy = false;
    function update(notice) {
      web.postMessage({
        project: dir && (path.basename(dir) || dir),
        dir,
        current: !!dir && current(dir),
        cli: !!dir && autoFor(dir),
        notice,
      });
    }
    home = { panel, update };
    panel.onDidDispose(() => {
      if (home?.panel === panel) home = undefined;
    });
    const url = (root, name) => web.asWebviewUri(Uri.joinPath(root, name)).toString();
    const nonce = randomBytes(18).toString('hex');
    web.onDidReceiveMessage(async (message) => {
      if (home?.panel !== panel) return;
      if (busy) return update('A chat action is already in progress.');
      if (message.action === 'ready') return update();
      if (!local()) return update('Open a trusted local folder first.');
      if (!panel.active) return update('Return to New chat to try again.');
      busy = true;
      try {
        if (message.action === 'context' && dir && current(dir)) return await run('crystal.brain.inspect');
        if (message.action === 'choose' || (!dir && ws.workspaceFolders?.length)) {
          await refresh();
          dir = (await chooseProject()) || dir;
          if (message.action === 'choose' || !dir) return update();
          if (!panel.active || !local()) return update('Check the selected project and try again.');
        }
        const { agent, draft } = message;
        if (
          message.action !== 'launch' ||
          !Object.hasOwn(agents, agent) ||
          typeof draft !== 'string' ||
          draft.length > 24000
        )
          return;
        if ((!dir || !autoFor(dir)) && agentState(agents[agent]) === 'Unavailable') {
          update('Install ' + agents[agent].label + ' first.');
          return run('workbench.extensions.search', '@id:' + agents[agent].id);
        }
        if (agents[agent].managed) {
          if (!dir || !current(dir)) return update('Open the selected project first. Your draft stays here.');
          if (await openAgent(agent, 'create', draft)) panel.dispose();
          else update('Open one trusted local project or return to the existing chat.');
          return;
        }
        if (draft.trim()) await v.env.clipboard.writeText(draft);
        const result = dir ? await route(dir, { agent }) : await openAgent(agent, 'create');
        if (home?.panel !== panel) return;
        if (result === true) {
          panel.dispose();
          return;
        }
        if (result === false) return update('Could not open ' + agents[agent].label + '. Check the extension and try again.');
        update(draft.trim() ? 'Draft copied. Paste in the agent to send.' : '');
      } catch {
        if (home?.panel === panel) update('Could not open this project or agent. Your draft is still here.');
      } finally {
        busy = false;
      }
    });
    web.html = (await fs.readFile(Uri.joinPath(media, 'start.html').fsPath, 'utf8'))
      .replaceAll('%nonce%', nonce)
      .replaceAll('%source%', web.cspSource)
      .replace('%font%', url(fonts, 'codicon.ttf'))
      .replace('%logo%', url(media, 'symbol.svg'));
  }
  async function route(dir, intent) {
    if (!local()) return;
    if (!current(dir)) {
      if (intent)
        await state.update('sidebar.next.' + projectKey(dir), { ...intent, expires: Date.now() + 120000 });
      return run('vscode.openFolder', Uri.file(dir), { forceReuseWindow: true });
    }
    if (intent?.agent) {
      if (!autoFor(dir)) return openAgent(intent.agent, 'create');
      const options = catalog.cliOptions(intent.agent, dir, true);
      if (!options) return warn('Official CLI unavailable. No session started.');
      await checkpoint();
      if (!local() || !current(dir)) return;
      const term = w.createTerminal({ ...options, location: v.TerminalLocation.Editor });
      term.show();
      return true;
    }
    if (intent?.key) {
      const row = rows.find((r) => r.provider + r.id === intent.key && r.project === projectKey(dir));
      if (!row) return warn('Conversation unavailable. Refresh history or use the provider picker.');
      const existing = terminals.get(intent.key);
      if (existing) {
        await checkpoint();
        existing.show();
        return;
      }
      if (row.busy) return warn('Antigravity reports this conversation is open. Use its current window.');
      const options = catalog.resumeOptions(row, dir, autoFor(dir));
      if (!options) return openAgent(row.provider, 'sessions');
      await checkpoint();
      if (!local() || !current(dir)) return;
      const term = w.createTerminal({ ...options, location: v.TerminalLocation.Editor });
      terminals.set(intent.key, term);
      term.show();
      publish();
    }
  }
  async function handoff() {
    const [dir] = folders();
    if (!dir || !current(dir)) return;
    const key = 'sidebar.next.' + projectKey(dir);
    const intent = state.get(key);
    if (!intent) return;
    await state.update(key, undefined);
    if (intent?.expires > Date.now()) {
      await refresh();
      await route(dir, intent);
    }
  }
  async function attach(project) {
    const choices = (await catalog.gravity())
      .filter((r) => !state.get(link(r.id)))
      .map((r) => ({
        label: r.title,
        detail: new Date(r.time).toLocaleString() + ' · ' + r.id,
        id: r.id,
      }));
    if (!choices.length) return w.showInformationMessage('No unlinked Antigravity CLI conversations found.');
    const item = await w.showQuickPick(choices, {
      title: 'Link Antigravity history to ' + project.name,
      placeHolder: 'Only choose a conversation belonging to this project. The CLI omits project information.',
    });
    if (item) await state.update(link(item.id), { project: project.id });
  }
  async function manage(row, p) {
    const claude = row.provider === 'claude';
    const action = await w.showQuickPick(
      claude
        ? ['Rename Claude session', 'Archive Claude session']
        : ['Rename in Crystal', 'Unlink from project'],
      { title: row.title },
    );
    if (!action) return;
    if (action.startsWith('Rename')) {
      const name = (await w.showInputBox({ title: action, value: row.title }))?.trim();
      if (!name) return;
      if (claude) await (await catalog.sdk()).renameSession(row.id, catalog.label(name), { dir: p.dir });
      else await state.update(link(row.id), { project: p.id, alias: catalog.label(name) });
    } else if (!claude) await state.update(link(row.id), undefined);
    else if ((await warn('Archive this Claude session?', { modal: true }, 'Archive')) === 'Archive')
      await (await catalog.sdk()).archiveSession(row.id, { dir: p.dir });
  }
  const shortcuts = new Map(
    Object.entries({
      brain: 'crystal.brain.inspect',
      review: 'crystal.review.focus',
      snapshots: 'crystal.snapshots.focus',
      extensions: 'workbench.view.extensions',
      usage: 'crystal.workspace.usage',
      settings: 'workbench.action.openSettings',
      trust: 'workbench.trust.manage',
      browser: 'crystal.workspace.browser',
      browserAgents: 'crystal.browser.agents',
      mode: 'crystal.workspace.switch',
      embedded: 'crystal.workspace.embedded',
      code: 'crystal.workspace.developer',
      edits: 'crystal.workspace.toggleAutoEdits',
      explorer: 'workbench.view.explorer',
    }),
  );
  async function handle({ action, id, key }) {
    if (shortcuts.has(action)) return run(shortcuts.get(action));
    if (action === 'folder') {
      const dir = await folder();
      if (dir) return run('vscode.openFolder', Uri.file(dir));
      return;
    }
    if (!local()) return warn('Conversation history requires a trusted local workspace.');
    if ((action === 'compare' || action === 'rollback') && view?.visible) return checkpoint.act?.(id, action);
    if (action === 'new') return start();
    if (action === 'refresh') return refresh();
    if (action === 'picker' && Object.hasOwn(agents, key)) return openAgent(key, 'sessions');
    const p = projects.find((p) => p.id === id);
    if (!p) return;
    if (action === 'forget' && !folders().some((dir) => projectKey(dir) === id)) {
      if (
        (await warn(
          'Forget ' + p.name + ' and its Crystal links? Provider history stays intact.',
          { modal: true },
          'Forget',
        )) !== 'Forget'
      )
        return;
      for (const k of state
        .keys()
        .filter((k) => k.startsWith('sidebar.gravity.') && state.get(k)?.project === id))
        await state.update(k, undefined);
      await state.update(prefix + id, undefined);
      return refresh();
    }
    if (p.missing) return;
    if (action === 'project') return route(p.dir);
    if (action === 'link') await attach(p);
    const row = rows.find((r) => r.provider + r.id === key && r.project === id);
    if (row && action === 'resume') return route(p.dir, { key });
    if (row && action === 'manage') await manage(row, p);
    await refresh();
  }
  register('newConversation', start);
  register('searchConversations', async () => {
    await run('crystal.sessions.focus');
    view?.webview.postMessage({ search: true });
  });
  own(
    w.registerWebviewViewProvider('crystal.sessions', {
      async resolveWebviewView(panel) {
        view = panel;
        const web = panel.webview;
        const media = Uri.joinPath(context.extensionUri, 'sidebar');
        const fonts = Uri.file(path.join(v.env.appRoot, 'out', 'media'));
        web.options = { enableScripts: true, localResourceRoots: [media, fonts] };
        const nonce = randomBytes(18).toString('hex');
        const url = (dir, name) => web.asWebviewUri(Uri.joinPath(dir, name)).toString();
        web.html = (await fs.readFile(Uri.joinPath(media, 'index.html').fsPath, 'utf8'))
          .replaceAll('%nonce%', nonce)
          .replaceAll('%source%', web.cspSource)
          .replace('%font%', url(fonts, 'codicon.ttf'))
          .replace('%script%', url(media, 'view.js'));
        panel.onDidDispose(() => {
          if (view === panel) view = undefined;
        });
        panel.onDidChangeVisibility(() => {
          visibility(panel.visible);
          if (panel.visible) schedule();
        });
        web.onDidReceiveMessage((message) =>
          handle(message).catch(() =>
            warn('Conversation action failed. Check the provider and refresh history.'),
          ),
        );
        schedule();
      },
    }),
    w.onDidCloseTerminal((t) => {
      for (const [k, item] of terminals) if (item === t) terminals.delete(k);
      schedule();
    }),
    w.tabGroups.onDidChangeTabs(publish),
    w.onDidChangeActiveTerminal(publish),
    w.onDidChangeActiveTextEditor(publish),
    w.onDidChangeWindowState((s) => {
      if (s.focused && view?.visible) schedule();
    }),
    ws.onDidGrantWorkspaceTrust(() => {
      schedule();
      void handoff().catch(() => {});
    }),
    ws.onDidChangeWorkspaceFolders(schedule),
    {
      dispose() {
        clearTimeout(timer);
        epoch++;
      },
    },
  );
  return handoff;
}
module.exports = { install };
