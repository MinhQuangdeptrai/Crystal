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
  jcode: { label: 'Custom Provider', managed: true },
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

function install(context, inspector, checkpoint = async () => {}, custom) {
  const vscode = require('vscode');
  const { window, commands, extensions, workspace } = vscode;
  const execute = (command, ...args) => commands.executeCommand(command, ...args);
  const own = (...items) => context.subscriptions.push(...items);
  const stateKey = 'crystal.workspace.layout.v1';
  const previousState = context.workspaceState.get(stateKey);
  let state = previousState || { mode: 'developer', layouts: {} };
  let switching = false;
  const bar = window.createStatusBarItem('crystal.mode', vscode.StatusBarAlignment.Left, 99);
  const chat = window.createStatusBarItem('crystal.chat', vscode.StatusBarAlignment.Left, 100);
  chat.name = 'Return to Crystal Chat';
  chat.text = '$(sparkle) Vibe Mode';
  chat.tooltip = 'Open in Agents (Ctrl+Alt+1)';
  chat.command = 'crystal.workspace.vibe';
  own(chat);
  bar.name = 'Crystal workspace mode';
  bar.command = 'crystal.workspace.switch';
  const register = (id, callback) => own(commands.registerCommand('crystal.workspace.' + id, callback));

  function agentState(agent) {
    if (workspace.workspaceFolders?.length && !workspace.isTrusted) return 'Restricted Mode';
    if (agent.managed) return 'Installed';
    const client = extensions.getExtension(agent.id);
    if (!client) return 'Unavailable';
    return client.isActive ? 'Active' : 'Installed';
  }
  const viewKey = 'crystal.workspace.navigationVisible';
  const handoff = require('./sidebar.cjs').install(context, agents, agentState, openAgent, register, visible => {
    if (!switching && state.mode === 'vibe') void context.workspaceState.update(viewKey, visible);
  }, checkpoint);
  own(bar, window.registerTreeDataProvider('crystal.contextInspector', inspector));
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
  register('home', () => execute('crystal.sessions.focus'));
  register('createProject', createProject);
  require('./review.cjs').install(context);
  require('./browser.cjs').install(context);
  async function display(mode) {
    const vibe = mode === 'vibe';
    await execute('setContext', 'crystal.vibeMode', vibe);
    await execute('setContext','crystal.embeddedMode',mode==='embedded');
    bar.text = vibe ? '$(comment-discussion) Classic Chat' : mode==='embedded'?'$(circuit-board) Embedded Mode':'$(code) Developer Mode';
    bar.tooltip = 'Switch Crystal workspace mode';
    bar.show();
    if (vibe) chat.hide(); else chat.show();
  }
  async function openAgent(key, intent = 'open', draft = '') {
    const client = agents[key];
    if (workspace.workspaceFolders?.length && !workspace.isTrusted) {
      return window.showInformationMessage(client.label + ' requires a trusted workspace.');
    }
    if (client.managed) return custom.chat(draft);
    if (!extensions.getExtension(client.id)) return findExtension(key);
    const action = client[intent] || client.open;
    try {
      if (!(await commands.getCommands(true)).includes(action)) throw Error();
      await checkpoint();
      if (intent === 'create') {
        // A new conversation command alone can leave the vendor view hidden.
        await execute(client.editor || client.open);
      }
      await execute(action);
      return true;
    } catch {
      window.showWarningMessage(
        client.label + ' is unavailable. Check Workspace Trust and the official extension.',
      );
      return false;
    }
  }
  for (const key of Object.keys(agents)) {
    register(key, () => openAgent(key));
    register(key + 'Sessions', () => openAgent(key, 'sessions'));
  }
  register('sideChat', () => {
    if (workspace.workspaceFolders?.length && !workspace.isTrusted) {
      return window.showInformationMessage('Custom Provider requires a trusted workspace.');
    }
    return custom.chat('', vscode.ViewColumn.Beside);
  });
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
    if(mode==='embedded')return execute('crystal.embedded.focus');
    if (mode === 'vibe') {
      await execute('workbench.action.closeAuxiliaryBar');
      await execute('crystal.sessions.focus');
      if (!window.tabGroups.all.some(group=>group.tabs.length)) await execute('crystal.workspace.newConversation');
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
        if(mode==='embedded')await focus(mode);
        if (mode === 'vibe') await execute('crystal.sessions.focus');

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
  async function openVibe() {
    try {
      await execute('workbench.action.openWorkspaceInAgentsWindow', { reveal: 'new' });
    } catch {
      window.showErrorMessage('Could not open Agents. Check that Chat and Agent Host are enabled.');
    }
  }
  register('vibe', openVibe);
  register('developer', () => switchMode('developer'));
  register('embedded',()=>switchMode('embedded'));
  register('switch', async()=>{
    const choice=await window.showQuickPick(['Vibe','Developer','Embedded','Classic Chat'],{title:'Crystal workspace mode'});
    if (choice === 'Vibe') return openVibe();
    if(choice)await switchMode(choice === 'Classic Chat' ? 'vibe' : choice.toLowerCase());
  });
  // The workbench may restore its sidebar before the extension sets the view's when-clause.
  const restoreNavigation = state.mode === 'vibe' && context.workspaceState.get(viewKey, true);
  return display(state.mode).then(async () => {
    await handoff();
    if(state.mode==='embedded')await focus('embedded');
    if (restoreNavigation && state.mode === 'vibe') await execute('crystal.sessions.focus');
    if (state.mode === 'vibe' && !previousState) {
      await focus('vibe');
      await context.workspaceState.update(stateKey, state);
    } else if (restoreNavigation && !window.tabGroups.all.some(group=>group.tabs.length)) {
      await execute('crystal.workspace.newConversation');
    }
  });
}
function projectNameError(name) {
  if (!name.trim() || name !== name.trim() || name.length > 100 || name.endsWith('.') ||
      /[<>:"/\\|?*\x00-\x1f]/.test(name) || /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(name))
    return 'Use a valid Windows folder name.';
}

module.exports = { install, leaves, compatible, projectNameError };
