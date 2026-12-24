'use strict';

const { mkdir } = require('node:fs/promises');

// Only store editor geometry. The workbench owns tabs, pinning, dimensions and view placement.
function leaves(layout) {
  if (!layout || !Array.isArray(layout.groups) || !layout.groups.length) return 0;
  return layout.groups.reduce((sum, group) => sum + (group.groups ? leaves(group) : 1), 0);
}
function compatible(current, saved) {
  return leaves(current) > 0 && leaves(current) === leaves(saved);
}

const agents = {
  claude: {
    id: 'anthropic.claude-code',
    label: 'Claude Code', icon: 'sparkle',
    open: 'claudeVSCodeSidebarSecondary.focus',
    editor: 'claude-vscode.primaryEditor.open',
    create: 'claude-vscode.newConversation',
    sessions: 'claudeVSCodeSessionsList.focus',
  },
  antigravity: {
    id: 'google.google-antigravity',
    label: 'Antigravity', icon: 'comment-discussion',
    open: 'antigravity.panel.focus',
    create: 'antigravity.startNewConversation',
    sessions: 'antigravity.searchConversations',
  },
};

function install(context, inspector, usage) {
  const vscode = require('vscode');
  const { window, commands, extensions, workspace, TreeItem, ThemeIcon } = vscode;
  const execute = (command, ...args) => commands.executeCommand(command, ...args);
  const own = (...items) => context.subscriptions.push(...items);
  const stateKey = 'crystal.workspace.layout.v1';
  const previousState = context.workspaceState.get(stateKey);
  let state = previousState || { mode: 'vibe', layouts: {} };
  let switching = false;
  const bar = window.createStatusBarItem('crystal.mode', vscode.StatusBarAlignment.Left, 99);
  bar.name = 'Crystal workspace mode';
  bar.command = 'crystal.workspace.switch';
  const changed = new vscode.EventEmitter();
  const register = (id, callback) => own(commands.registerCommand('crystal.workspace.' + id, callback));

  function row(label, icon, command, description) {
    const item = new TreeItem(label);
    item.iconPath = new ThemeIcon(icon);
    item.description = description;
    item.command = { title: label, command };
    return item;
  }
  function group(label, children) {
    const item = new TreeItem(label, vscode.TreeItemCollapsibleState.Expanded);
    item.id = label;
    item.children = children;
    return item;
  }
  function agentState(agent) {
    if (workspace.workspaceFolders?.length && !workspace.isTrusted) return 'Restricted Mode';
    const client = extensions.getExtension(agent.id);
    if (!client) return 'Unavailable';
    return client.isActive ? 'Active' : 'Installed';
  }
  const provider = {
    onDidChangeTreeData: changed.event,
    getTreeItem: (item) => item,
    getChildren(item) {
      if (item) return item.children || [];
      return [
        row('Project Explorer', 'files', 'workbench.view.explorer'),
        row('Open Folder', 'folder-opened', 'workbench.action.files.openFolder'),
        row('Create Project', 'new-folder', 'crystal.workspace.createProject'),
        row('Recent Projects', 'history', 'workbench.action.openRecent'),
        row('Crystal Brain', 'database', 'crystal.brain.inspect'),
        row('Browser', 'globe', 'crystal.workspace.browser'),
        row('Usage', 'graph', 'crystal.workspace.usage', usage.summary()),
        row('Settings', 'gear', 'workbench.action.openSettings'),
      ];
    },
  };
  const sessions = {
    ...provider,
    getChildren(item) {
      if (item) return item.children || [];
      return [group(workspace.name || 'No workspace open', Object.entries(agents).map(([key, agent]) => {
        const item = row(agent.label, agent.icon, 'crystal.workspace.' + key + 'Sessions', agentState(agent));
        item.tooltip = 'Open the official session list. Sign-in and conversation state are reported by the provider.';
        return item;
      }))];
    },
  };
  const navigation = window.createTreeView('crystal.workspace', { treeDataProvider: provider });
  const conversations = window.createTreeView('crystal.sessions', { treeDataProvider: sessions });
  const viewKey = 'crystal.workspace.navigationVisible';
  own(
    bar,
    changed,
    navigation, conversations,
    navigation.onDidChangeVisibility(({ visible }) => {
      if (!switching && state.mode === 'vibe') void context.workspaceState.update(viewKey, visible);
    }),
    window.registerTreeDataProvider('crystal.contextInspector', inspector),
    extensions.onDidChange(refresh),
    workspace.onDidGrantWorkspaceTrust(refresh),
    workspace.onDidChangeWorkspaceFolders(refresh),
    usage.onChange(() => changed.fire()),
  );

  function refresh() {
    changed.fire();
  }
  async function createProject() {
    const [parent] = (await window.showOpenDialog({
      canSelectFiles: false, canSelectFolders: true, canSelectMany: false, openLabel: 'Choose parent folder',
    })) || [];
    if (!parent || parent.scheme !== 'file') return;
    const name = await window.showInputBox({
      title: 'Create project folder',
      prompt: 'Name the new folder',
      validateInput: projectNameError,
    });
    if (!name || projectNameError(name)) return;
    const target = vscode.Uri.joinPath(parent, name);
    try {
      await mkdir(target.fsPath);
    } catch {
      window.showErrorMessage('Crystal could not create the folder. Choose an unused name in a writable location.');
      return;
    }
    return execute('vscode.openFolder', target, { forceNewWindow: true });
  }
  function findExtension(key) {
    return execute('workbench.extensions.search', '@id:' + agents[key].id);
  }
  register('home', () => execute('crystal.workspace.focus'));
  register('createProject', createProject);
  register('searchConversations', async () => {
    const selection = await window.showQuickPick(Object.entries(agents).map(([key, agent]) => ({
      key, label: agent.label, description: agentState(agent),
    })), { title: 'Search Conversations', placeHolder: 'Choose the official conversation list' });
    if (selection) await openAgent(selection.key, 'sessions');
  });
  require('./review.cjs').install(context);
  require('./browser.cjs').install(context);
  register('newConversation', async () => {
    const selected = await window.showQuickPick(Object.entries(agents).map(([key, agent]) => ({
      key, label: agent.label, description: agentState(agent),
    })), { title: 'New conversation', placeHolder: 'Choose an official agent' });
    if (selected) await openAgent(selected.key, 'create');
  });

  async function display(mode) {
    const vibe = mode === 'vibe';
    await execute('setContext', 'crystal.vibeMode', vibe);
    bar.text = vibe ? '$(sparkle) Vibe Mode' : '$(code) Developer Mode';
    bar.tooltip = 'Switch Crystal workspace mode';
    bar.show();
  }
  async function openAgent(key, intent = 'open') {
    const client = agents[key];
    if (workspace.workspaceFolders?.length && !workspace.isTrusted) {
      return window.showInformationMessage(client.label + ' requires a trusted workspace.');
    }
    if (!extensions.getExtension(client.id)) return findExtension(key);
    const action = client[intent] || client.open;
    try {
      if (!(await commands.getCommands(true)).includes(action)) throw Error();
      await execute(action);
    } catch {
      window.showWarningMessage(
        client.label + ' is unavailable. Check Workspace Trust and the official extension.',
      );
    } finally {
      refresh();
    }
  }
  for (const key of Object.keys(agents)) {
    register(key, () => openAgent(key));
    register(key + 'Sessions', () => openAgent(key, 'sessions'));
  }
  register('review', async () => {
    const uri = window.activeTextEditor?.document.uri;
    const git = extensions.getExtension('vscode.git');
    if (workspace.isTrusted && git && uri?.scheme === 'file') {
      const api = (await git.activate()).getAPI(1);
      const repo = api.getRepository(uri);
      if (repo) {
        const states = [repo.state.workingTreeChanges, repo.state.indexChanges, repo.state.mergeChanges];
        if (states.some((items) => items.some((item) => item.uri.toString() === uri.toString()))) {
          return execute('git.openChange', uri);
        }
      }
    }
    return execute('workbench.view.scm');
  });
  register('preview', async () => {
    const editor = window.activeTextEditor;
    if (editor?.document.languageId === 'markdown')
      return execute('markdown.showPreviewToSide', editor.document.uri);
    return execute('crystal.workspace.browser');
  });

  async function focus(mode) {
    if (mode === 'vibe') {
      await execute('crystal.review.focus');
      await execute('crystal.sessions.focus');
    } else {
      await execute('workbench.action.closeAuxiliaryBar');
      await execute('workbench.view.explorer');
    }
  }
  async function switchMode(mode) {
    if (switching) return;
    switching = true;
    let original;
    try {
      const prior = state.mode;
      if (mode === prior) {
        if (mode === 'vibe') await execute('crystal.workspace.focus');

        return;
      }
      original = await execute('vscode.getEditorLayout');
      const layouts = { ...state.layouts, [prior]: original };
      const saved = layouts[mode];
      await display(mode);
      if (compatible(original, saved)) await execute('vscode.setEditorLayout', saved);
      await focus(mode);
      if (mode === 'vibe') await context.workspaceState.update(viewKey, true);
      const next = { mode, layouts };
      await context.workspaceState.update(stateKey, next);
      state = next;

      if (saved && !compatible(original, saved))
        window.setStatusBarMessage('Crystal kept the current editor groups to preserve open work.', 5000);
    } catch {
      await display(state.mode);
      if (original && compatible(await execute('vscode.getEditorLayout'), original))
        await execute('vscode.setEditorLayout', original);
      await focus(state.mode);
      window.showErrorMessage('Crystal could not switch modes. The previous mode remains selected.');
    } finally {
      switching = false;
    }
  }
  register('vibe', () => switchMode('vibe'));
  register('developer', () => switchMode('developer'));
  register('switch', () => switchMode(state.mode === 'vibe' ? 'developer' : 'vibe'));
  // The workbench may restore its sidebar before the extension sets the view's when-clause.
  const restoreNavigation = state.mode === 'vibe' && context.workspaceState.get(viewKey, true);
  return display(state.mode).then(async () => {
    if (restoreNavigation && state.mode === 'vibe') await execute('crystal.workspace.focus');
    if (state.mode === 'vibe' && !previousState) {
      await focus('vibe');
      await context.workspaceState.update(stateKey, state);
    }
  });
}
function projectNameError(name) {
  if (!name.trim() || name !== name.trim() || name.length > 100 || name.endsWith('.') ||
      /[<>:"/\\|?*\x00-\x1f]/.test(name) || /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(name))
    return 'Use a valid Windows folder name.';
}

module.exports = { install, leaves, compatible, projectNameError };
