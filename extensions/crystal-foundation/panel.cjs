'use strict';
const vscode = require('vscode');
const path = require('node:path');
const crypto = require('node:crypto');
const { Client } = require('./brain/client.cjs');
const { types } = require('./brain/store.cjs');
const { serve } = require('./brain/mcp.cjs');
const { allowed } = require('./brain/scope.cjs');

function install(context) {
  const ws = vscode.workspace,
    ui = vscode.window;
  const changed = new vscode.EventEmitter();
  const roots = new Map();
  const log = ui.createOutputChannel('Crystal Brain');
  context.subscriptions.push(log);
  const item = (label, description, children, expanded = false) => {
    const ti = new vscode.TreeItem(label, children?.length ? (expanded ? 2 : 1) : 0);
    ti.description = description;
    ti.children = children;
    return ti;
  };
  function ref(s, r) {
    const ti = item(
      r.name || r.path || r.module,
      r.name ? r.path + ':' + r.line : r.kind || r.type || String(r.files ?? ''),
    );
    if (r.path)
      ti.command = {
        command: 'crystal.brain.open',
        title: 'Open source',
        arguments: [s.folder.uri.toString(), r.path, r.line || 1],
      };
    if (r.hash) ti.tooltip = r.hash;
    return ti;
  }
  function rows(s) {
    const p = s.panel;
    if (!p) return [item(s.error || (s.scanning ? 'Indexing' : 'Waiting for index'))];
    const { stats, meta } = p;
    const list = [
      item(
        s.error || (s.scanning ? 'Indexing' : meta ? 'Indexed' : 'Index cleared'),
        meta ? meta.branch + ' · ' + new Date(meta.updated).toLocaleString() : '',
      ),
      item(stats.files + ' files · ' + stats.symbols + ' symbols', stats.links + ' local references'),
      item(
        'Memory',
        stats.verified + ' verified · ' + stats.proposals + ' proposals · ' + stats.stale + ' stale',
      ),
    ];
    if (meta)
      list.push(
        item(
          'Last scan',
          meta.inspected +
            ' inspected · ' +
            meta.parsed +
            ' parsed · ' +
            meta.updatedFiles +
            ' updated · ' +
            meta.skipped +
            ' skipped · ' +
            meta.removed +
            ' removed · ' +
            meta.invalidated +
            ' invalidated',
        ),
      );
    if (s.share) list.push(item('MCP sharing enabled', 'Read-only'));
    const sourceRows = (arr) => arr.map((x) => ref(s, x));
    const note = (r) => {
      const ti = item(r.kind + ' · ' + r.body.slice(0, 90), r.status, sourceRows(r.sources));
      ti.tooltip = r.body + '\n' + r.origin + ' · ' + new Date(r.updated).toLocaleString();
      return ti;
    };
    if (s.results)
      list.push(
        item(
          'Task context',
          s.results.truncated ? 'Limited by size' : 'Indexed snapshot',
          s.results.items.map((r) => (r.sources ? note(r) : ref(s, r))),
          true,
        ),
      );
    list.push(
      item('Files', 'First 40', sourceRows(p.files)),
      item('Symbols', 'First 40', sourceRows(p.symbols)),
      item('Modules and entry points', 'Directory groups and declarations', sourceRows(p.overview)),
      item(
        'Architecture and conventions',
        '',
        p.notes.filter((r) => ['architecture', 'convention'].includes(r.kind)).map(note),
      ),
      item('Technical decisions', '', p.notes.filter((r) => r.kind === 'decision').map(note)),
      item(
        'Tasks, issues and tests',
        '',
        p.notes.filter((r) => !['decision', 'architecture', 'convention'].includes(r.kind)).map(note),
      ),
      item('Needs review', '', p.notes.filter((r) => r.status !== 'verified').map(note)),
    );
    return list;
  }
  const provider = {
    onDidChangeTreeData: changed.event,
    getTreeItem: (t) => t,
    getChildren(t) {
      if (t) return t.children || [];
      if (!ws.isTrusted) return [item('Restricted Mode', 'Brain is off')];
      if (!roots.size) return [item('Open a local project')];
      return [...roots.values()].map((s) => item(s.folder.name, '', rows(s), true));
    },
  };
  context.subscriptions.push(changed, ui.registerTreeDataProvider('crystal.brain', provider));
  const valid = (s) => ws.isTrusted && roots.get(s.folder.uri.toString()) === s;
  const notify = () => changed.fire(undefined);
  async function scan(s, force = false) {
    if (!valid(s) || s.cleared) return;
    if (s.scanning) {
      s.full = true;
      s.force ||= force;
      return;
    }
    s.scanning = true;
    s.error = null;
    notify();
    const paths = s.full ? undefined : [...s.paths];
    s.paths.clear();
    s.full = false;
    try {
      s.panel = await s.client.call('scan', { paths, force });
      s.results = null;
      if (s.panel.meta?.parsed || s.panel.meta?.removed) log.appendLine(JSON.stringify(s.panel.stats));
    } catch (e) {
      s.error = e.message;
      log.appendLine(s.error);
      s.panel = null;
      s.results = null;
    } finally {
      s.scanning = false;
      if (valid(s)) {
        notify();
        if (s.full || s.paths.size) {
          const next = s.force;
          s.force = false;
          schedule(s, null, next);
        }
      }
    }
  }
  function schedule(s, uri, force = false) {
    if (!valid(s) || s.cleared) return;
    if (uri) {
      const p = path.relative(s.folder.uri.fsPath, uri.fsPath).split(path.sep).join('/');
      if (!allowed(p, s.exclude)) return;
      if (p.endsWith('.gitignore') || s.paths.size > 100) s.full = true;
      else if (!s.full) s.paths.add(p);
    } else s.full = true;
    s.results = null;
    s.force ||= force;
    if (!s.timer)
      s.timer = setTimeout(() => {
        s.timer = null;
        const f = s.force;
        s.force = false;
        void scan(s, f);
      }, 450);
  }
  function closeAll() {
    for (const s of roots.values()) {
      clearTimeout(s.timer);
      s.watcher.dispose();
      s.share?.dispose();
      s.client.dispose();
    }
    roots.clear();
  }
  function start() {
    closeAll();
    log.appendLine(
      JSON.stringify({
        trusted: ws.isTrusted,
        storage: context.globalStorageUri.scheme,
        folders: ws.workspaceFolders?.map((f) => f.uri.scheme),
      }),
    );
    if (
      ws.isTrusted &&
      !vscode.env.remoteName &&
      ['file', 'vscode-userdata'].includes(context.globalStorageUri.scheme) &&
      path.isAbsolute(context.globalStorageUri.fsPath)
    ) {
      for (const folder of ws.workspaceFolders || []) {
        if (folder.uri.scheme !== 'file') continue;
        const exclude = ws.getConfiguration('crystal.brain', folder.uri).get('exclude', []);
        const client = new Client({
          root: folder.uri.fsPath,
          storage: context.globalStorageUri.fsPath,
          trusted: true,
          exclude,
        });
        const watcher = ws.createFileSystemWatcher(new vscode.RelativePattern(folder, '**/*'));
        const s = { folder, client, watcher, exclude, paths: new Set(), full: true };
        roots.set(folder.uri.toString(), s);
        watcher.onDidChange((u) => schedule(s, u));
        watcher.onDidCreate((u) => schedule(s, u));
        watcher.onDidDelete((u) => schedule(s, u));
        void scan(s);
      }
    }
    notify();
  }
  context.subscriptions.push(
    { dispose: closeAll },
    ws.onDidGrantWorkspaceTrust(start),
    ws.onDidChangeWorkspaceFolders(start),
    ws.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('crystal.brain.exclude')) start();
    }),
  );
  start();
  const git = vscode.extensions.getExtension('vscode.git');
  if (git && ws.isTrusted)
    git.activate().then(
      (api) => {
        const gitApi = api.getAPI(1);
        function watch(repo) {
          let previous = '';
          context.subscriptions.push(
            repo.state.onDidChange(() => {
              const next = repo.state.HEAD?.name + '@' + repo.state.HEAD?.commit;
              if (previous === next) return;
              previous = next;
              for (const s of roots.values())
                if (
                  s.folder.uri.fsPath === repo.rootUri.fsPath ||
                  s.folder.uri.fsPath.startsWith(repo.rootUri.fsPath + path.sep)
                )
                  schedule(s);
            }),
          );
        }
        gitApi.repositories.forEach(watch);
        context.subscriptions.push(gitApi.onDidOpenRepository(watch));
      },
      () => {},
    );
  function command(name, handler) {
    context.subscriptions.push(
      vscode.commands.registerCommand('crystal.brain.' + name, async (...args) => {
        try {
          if (!ws.isTrusted || !roots.size) {
            ui.showWarningMessage('Open a trusted local workspace first.');
            return;
          }
          let s;
          if (name === 'open') s = roots.get(args[0]);
          else if (roots.size === 1) s = [...roots.values()][0];
          else
            s = (
              await ui.showQuickPick(
                [...roots.values()].map((value) => ({
                  label: value.folder.name,
                  description: value.folder.uri.fsPath,
                  value,
                })),
              )
            )?.value;
          if (s && valid(s)) return await handler(s, ...args);
        } catch (e) {
          ui.showErrorMessage('Crystal Brain: ' + e.message);
        }
      }),
    );
  }
  command('open', async (s, _, file, line) => {
    const full = await s.client.call('path', { path: file });
    if (valid(s))
      await ui.showTextDocument(vscode.Uri.file(full), {
        selection: new vscode.Range(line - 1, 0, line - 1, 0),
      });
  });
  command('inspect', async (s) => {
    await vscode.commands.executeCommand('crystal.brain.focus');
    return { error: s.error, stats: s.panel?.stats, lastScan: s.panel?.meta };
  });
  for (const cmd of ['refresh', 'rebuild'])
    command(cmd, async (s) => {
      if (s.client.closed) {
        s.client = new Client({
          root: s.folder.uri.fsPath,
          storage: context.globalStorageUri.fsPath,
          trusted: true,
          exclude: s.exclude,
        });
      }
      s.cleared = false;
      s.full = true;
      await scan(s, cmd === 'rebuild');
      await vscode.commands.executeCommand('crystal.brain.focus');
    });
  command('clear', async (s) => {
    if (
      (await ui.showWarningMessage(
        'Clear this branch index? Notes will be marked stale. Indexing resumes on refresh or reopen.',
        { modal: true },
        'Clear',
      )) !== 'Clear' ||
      !valid(s)
    )
      return;
    s.panel = await s.client.call('clear');
    s.cleared = true;
    s.results = null;
    notify();
  });
  command('search', async (s) => {
    const query = await ui.showInputBox({
      title: 'Crystal Brain · Build task context',
      placeHolder: 'Symbol, module or task',
      ignoreFocusOut: true,
    });
    if (!query || !valid(s)) return;
    s.results = await s.client.call('query', {
      name: 'build_task_context',
      params: { query, budget: 8000 },
    });
    notify();
    await vscode.commands.executeCommand('crystal.brain.focus');
    if (!s.results?.items.length) ui.showInformationMessage('No indexed matches.');
  });
  command('memory', async (s) => {
    const choice = await ui.showQuickPick(
      [
        { label: 'Create proposal' },
        ...(s.panel?.notes || []).map((note) => ({
          label: note.kind + ' · ' + note.body.slice(0, 90),
          description: note.status,
          note,
        })),
      ],
      { title: 'Project memory · latest 100' },
    );
    if (!choice) return;
    const old = choice.note;
    const action = old
      ? await ui.showQuickPick(['update', 'verify', 'invalidate', 'delete'], {
          title: old.body.slice(0, 180),
        })
      : 'create';
    if (!action) return;
    const args = { action, id: old?.id };
    if (action === 'create' || action === 'update') {
      args.kind = await ui.showQuickPick(types, { title: 'Knowledge type' });
      if (!args.kind) return;
      args.body = await ui.showInputBox({
        title: 'Record and rationale · unverified until reviewed',
        value: old?.body,
      });
      if (!args.body) return;
      const paths = await ui.showInputBox({
        title: 'Supporting paths relative to root, separated by |',
        value: old?.sources.map((x) => x.path).join('|'),
      });
      if (!paths) return;
      args.paths = paths.split('|').map((p) => p.trim().replaceAll('\\', '/'));
      args.origin = await ui.showQuickPick(['human', 'agent'], { title: 'Source of this proposal' });
      if (!args.origin) return;
    } else if (
      (await ui.showWarningMessage(
        action + ' this record?',
        { modal: true, detail: old.body + '\n' + old.sources.map((r) => r.path).join('\n') },
        'Confirm',
      )) !== 'Confirm'
    )
      return;
    if (valid(s)) {
      s.panel = await s.client.call('write', args);
      s.results = null;
      notify();
    }
  });
  command('share', async (s) => {
    if (s.share) {
      s.share.dispose();
      s.share = null;
      notify();
      return;
    }
    if (
      (await ui.showInformationMessage(
        'Share read-only project knowledge for this window and copy the private MCP launch configuration?',
        {
          modal: true,
          detail:
            'Any client with the configuration can read this project index. Keep it private. Run this command again to disconnect.',
        },
        'Enable',
      )) !== 'Enable' ||
      !valid(s)
    )
      return;
    const key = crypto.randomBytes(24).toString('hex');
    const bridge = serve(key, (name, params) => {
      if (!valid(s) || s.share !== bridge || s.scanning || s.timer || s.cleared)
        throw Error('Not available');
      return s.client.call('query', { name, params });
    });
    bridge.server.on('error', () => {
      s.share = null;
      notify();
    });
    await require('node:events').once(bridge.server, 'listening');
    if (!valid(s)) {
      bridge.dispose();
      return;
    }
    s.share = bridge;
    notify();
    await vscode.env.clipboard.writeText(
      JSON.stringify(
        {
          mcpServers: {
            crystal_brain: {
              command: process.execPath,
              args: [path.join(__dirname, 'brain', 'mcp.cjs'), key],
              env: { ELECTRON_RUN_AS_NODE: '1' },
            },
          },
        },
        null,
        2,
      ),
    );
  });
}
module.exports = { install };
