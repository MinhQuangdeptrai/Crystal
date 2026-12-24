'use strict';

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
    label: 'Claude Code',
    open: 'claudeVSCodeSidebarSecondary.focus',
    sessions: 'claudeVSCodeSessionsList.focus',
  },
  antigravity: {
    id: 'google.google-antigravity',
    label: 'Antigravity',
    open: 'antigravity.panel.focus',
    sessions: 'antigravity.searchConversations',
  },
};

function install(context, inspector) {
  const vscode = require('vscode');
  const { window, commands, extensions, workspace, TreeItem, ThemeIcon } = vscode;
  const execute = (command, ...args) => commands.executeCommand(command, ...args);
  const own = (...items) => context.subscriptions.push(...items);
  const stateKey = 'crystal.workspace.layout.v1';
  let state = context.workspaceState.get(stateKey) || { mode: 'developer', layouts: {} };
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
    if (!workspace.isTrusted) return 'Restricted Mode';
    const client = extensions.getExtension(agent.id);
    return !client ? 'Unavailable' : client.isActive ? 'Active' : 'Installed';
  }
  const provider = {
    onDidChangeTreeData: changed.event,
    getTreeItem: (item) => item,
    getChildren(item) {
      if (item) return item.children || [];
      return [
        group(
          'Agents',
          Object.entries(agents).flatMap(([key, agent]) => {
            const open = row(
              agent.label,
              'comment-discussion',
              'crystal.workspace.' + key,
              agentState(agent),
            );
            open.tooltip =
              'Local extension state only. Sign-in, sessions and permissions belong to ' + agent.label + '.';
            return [
              open,
              row(
                key === 'claude' ? 'Claude sessions' : 'Antigravity conversations',
                'history',
                'crystal.workspace.' + key + 'Sessions',
              ),
            ];
          }),
        ),
        group('Project', [
          row('Recent workspaces', 'folder-opened', 'workbench.action.openRecent'),
          row('Find a file', 'go-to-file', 'workbench.action.quickOpen'),
          row('Project Brain', 'database', 'crystal.brain.inspect'),
          row('Attach context manually', 'clippy', 'crystal.brain.manual', 'Preview'),
          row('Configure agent context', 'settings-gear', 'crystal.brain.agents'),
        ]),
        group('Review and run', [
          row('Source Control', 'source-control', 'workbench.view.scm'),
          row('Review active file', 'diff', 'crystal.workspace.review', 'Git diff'),
          row('Preview', 'open-preview', 'crystal.workspace.preview', 'Markdown or web'),
          row('Terminal', 'terminal', 'workbench.action.terminal.focus'),
        ]),
      ];
    },
  };
  const navigation = window.createTreeView('crystal.workspace', { treeDataProvider: provider });
  const viewKey = 'crystal.workspace.navigationVisible';
  own(
    bar,
    changed,
    navigation,
    navigation.onDidChangeVisibility(({ visible }) => {
      if (!switching && state.mode === 'vibe') void context.workspaceState.update(viewKey, visible);
    }),
    window.registerTreeDataProvider('crystal.contextInspector', inspector),
    extensions.onDidChange(() => changed.fire()),
    workspace.onDidGrantWorkspaceTrust(() => changed.fire()),
  );

  async function display(mode) {
    const vibe = mode === 'vibe';
    await execute('setContext', 'crystal.vibeMode', vibe);
    bar.text = vibe ? '$(sparkle) Vibe Mode' : '$(code) Developer Mode';
    bar.tooltip = 'Switch Crystal workspace mode';
    bar.show();
  }
  async function openAgent(key, sessions = false) {
    const client = agents[key];
    const available = workspace.isTrusted && extensions.getExtension(client.id);
    const action = sessions ? client.sessions : client.open;
    try {
      if (!available || !(await commands.getCommands(true)).includes(action)) throw Error();
      await execute(action);
    } catch {
      window.showWarningMessage(
        client.label + ' is unavailable. Check Workspace Trust and the official extension.',
      );
    } finally {
      changed.fire();
    }
  }
  for (const key of Object.keys(agents)) {
    register(key, () => openAgent(key));
    register(key + 'Sessions', () => openAgent(key, true));
  }
  register('review', async () => {
    const uri = window.activeTextEditor?.document.uri;
    const git = extensions.getExtension('vscode.git');
    if (workspace.isTrusted && git && uri?.scheme === 'file') return execute('git.openChange', uri);
    return execute('workbench.view.scm');
  });
  register('preview', async () => {
    const editor = window.activeTextEditor;
    if (editor?.document.languageId === 'markdown')
      return execute('markdown.showPreviewToSide', editor.document.uri);
    if (!workspace.isTrusted) return window.showInformationMessage('Open a Markdown file for preview.');
    return execute('simpleBrowser.show');
  });

  async function focus(mode) {
    if (mode === 'vibe') {
      // On the pinned clients Claude contributes a secondary view. Antigravity and
      // Crystal share the primary sidebar, so opening Antigravity is user-directed.
      if (workspace.isTrusted && extensions.getExtension(agents.claude.id)) await openAgent('claude');
      await execute('crystal.workspace.focus');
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
    if (restoreNavigation && state.mode === 'vibe') await focus('vibe');
  });
}
module.exports = { install, leaves, compatible };
