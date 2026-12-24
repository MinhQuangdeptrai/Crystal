'use strict';
const git = require('node:util').promisify(require('node:child_process').execFile);
const path = require('node:path');
const modified = new Set([0, 5]); // Git API Status.INDEX_MODIFIED and Status.MODIFIED.

function counts(text) {
  const result = new Map();
  for (const record of text.split('\0')) {
    const m = /^(\d+|-)\t(\d+|-)\t([\s\S]+)$/.exec(record);
    if (m) result.set(m[3], m[1] === '-' ? 'Binary' : '+' + m[1] + ' −' + m[2]);
  }
  return result;
}

function install(context) {
  const { commands, extensions, workspace, window, TreeItem, ThemeIcon, EventEmitter } = require('vscode');
  const changed = new EventEmitter();
  const watched = new Map();
  let api;
  const refresh = () => changed.fire();
  const watch = (repo) => {
    if (!watched.has(repo)) watched.set(repo, repo.state.onDidChange(refresh));
  };
  async function initialize() {
    if (api || !workspace.isTrusted || !workspace.workspaceFolders?.length) return;
    try {
      const builtIn = await extensions.getExtension('vscode.git')?.activate();
      if (api || !builtIn?.enabled) return;
      api = builtIn.getAPI(1);
      api.repositories.forEach(watch);
      context.subscriptions.push(api.onDidOpenRepository((repo) => { watch(repo); refresh(); }),
        api.onDidCloseRepository((repo) => {
          watched.get(repo)?.dispose();
          watched.delete(repo);
          refresh();
        }));
    } catch {
      // The native Source Control entry remains available.
    }
  }
  function item(label, icon, command, ...args) {
    const entry = new TreeItem(label);
    entry.iconPath = new ThemeIcon(icon);
    if (command) entry.command = { title: label, command, arguments: args };
    return entry;
  }
  const review = {
    onDidChangeTreeData: changed.event,
    getTreeItem: (entry) => entry,
    async getChildren(entry) {
      if (!workspace.isTrusted) return [item('Review Workspace Trust', 'shield', 'workbench.trust.manage')];
      await initialize();
      if (!entry) {
        const repos = (api?.repositories || []).filter((repo) => repo.rootUri.scheme === 'file' &&
          workspace.getWorkspaceFolder(repo.rootUri));
        if (!repos.length) return [item('Open Source Control', 'source-control', 'workbench.view.scm')];
        return repos.map((repo) => {
          const group = new TreeItem(path.basename(repo.rootUri.fsPath), 2);
          group.id = 'review:' + repo.rootUri.toString();
          group.repo = repo;
          return group;
        });
      }
      if (!entry.repo) return [];
      const repo = entry.repo;
      const changes = new Map([...repo.state.indexChanges, ...repo.state.workingTreeChanges, ...repo.state.mergeChanges]
        .map((change) => [change.uri.toString(), change]));
      if (!changes.size) return [item('No changed files', 'check')];
      let totals = new Map();
      try {
        const result = await git('git', ['--no-optional-locks', 'diff', '--no-ext-diff', '--no-textconv',
          '--no-renames', '--numstat', '-z', 'HEAD', '--'], {
          cwd: repo.rootUri.fsPath, windowsHide: true, timeout: 5000, maxBuffer: 1024 * 1024,
        });
        totals = counts(result.stdout);
      } catch {
        // Keep review usable when HEAD or its counts are unavailable.
      }
      return [...changes.values()].map(({ uri, status }) => {
        const relative = path.relative(repo.rootUri.fsPath, uri.fsPath).replaceAll('\\', '/');
        const row = modified.has(status) && repo.state.HEAD?.commit
          ? item(relative, 'diff', 'vscode.diff', api.toGitUri(uri, 'HEAD'), uri, relative + ' (HEAD ↔ Working Tree)')
          : item(relative, 'diff', 'git.openChange', uri);
        row.resourceUri = uri;
        row.description = totals.get(relative) || 'Counts unavailable';
        return row;
      });
    },
  };
  context.subscriptions.push(changed, { dispose: () => {
    for (const listener of watched.values()) listener.dispose();
  } }, workspace.onDidGrantWorkspaceTrust(refresh),
  window.registerTreeDataProvider('crystal.review', review),
  window.registerTreeDataProvider('crystal.permissions', {
    getTreeItem: (entry) => entry,
    getChildren: () => [
      item('Check Claude Code', 'sparkle', 'crystal.workspace.claude'),
      item('Check Antigravity', 'comment-discussion', 'crystal.workspace.antigravity'),
    ],
  }),
  commands.registerCommand('crystal.review.openSCM', () => commands.executeCommand('workbench.view.scm')));
}

module.exports = { install, counts };
