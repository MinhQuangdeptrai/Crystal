'use strict';
const vscode = require('vscode');
const path = require('node:path');
const crypto = require('node:crypto');
const fs = require('node:fs');
const { agents, connect, descriptor } = require('./brain/integration.cjs');
const { configure } = require('./brain/configure.cjs');
const { contextText } = require('./brain/agent.cjs');
const experiments = require('./brain/m3-results.json');
const { Client, indexing } = require('./brain/client.cjs');
const { types } = require('./brain/store.cjs');
const { serve } = require('./brain/mcp.cjs');
const { allowed } = require('./brain/scope.cjs');

function install(context, windowId, embedded) {
  const storage = context.globalStorageUri.fsPath;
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
    list.push(inspector(s));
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
    s.manual = null;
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
      const prior = s.panel?.meta?.branch;
      s.panel = await s.client.call('scan', { paths, force });
      for (const a of Object.values(s.agents)) {
        a.result = null;
        if (prior && prior !== s.panel.meta?.branch) {
          a.event = null;
          a.success = null;
        }
      }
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
    s.manual = null;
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
      for (const a of Object.values(s.agents)) a.connection?.dispose();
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
        const s = { folder, client, watcher, exclude, paths: new Set(), full: true, agents: {} };
        roots.set(folder.uri.toString(), s);
        watcher.onDidChange((u) => schedule(s, u));
        watcher.onDidCreate((u) => schedule(s, u));
        watcher.onDidDelete((u) => schedule(s, u));
        void scan(s);
        for (const agent of agents) void bind(s, agent);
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
          if (name === 'open' || (name === 'manual' && typeof args[0] === 'string')) s = roots.get(args[0]);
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
      for (const agent of agents)
        if (!s.agents[agent]?.connection || s.agents[agent]?.client !== s.client) {
          s.agents[agent]?.connection?.dispose();
          await bind(s, agent);
        }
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
    s.manual = null;
    for (const a of Object.values(s.agents)) {
      a.result = null;
      a.event = null;
      a.success = null;
    }
    s.results = null;
    notify();
  });
  function ensureReady(s) {
    if (!valid(s) || s.cleared || s.error) throw Error('Refresh the index and try again.');
    if (s.scanning || s.timer) throw Error(indexing);
  }
  command('search', async (s) => {
    ensureReady(s);
    const query = await ui.showInputBox({
      title: 'Crystal Brain · Build task context',
      placeHolder: 'Symbol, module or task',
      ignoreFocusOut: true,
    });
    if (!query || !valid(s)) return;
    ensureReady(s);
    const results = await s.client.call('query', {
      name: 'build_task_context',
      params: { query, budget: 8000 },
    });
    ensureReady(s);
    s.results = results;
    notify();
    await vscode.commands.executeCommand('crystal.brain.focus');
    if (!s.results?.items.length) ui.showInformationMessage('No indexed matches.');
  });
  command('manual', async (s) => {
    ensureReady(s);
    const query = await ui.showInputBox({
      title: 'Manual context · local preview only',
      placeHolder: 'Short task topic without secrets',
    });
    if (!query?.trim() || !valid(s)) return;
    s.manual = null;
    notify();
    const current = () => valid(s) && !s.cleared && !s.timer && !s.scanning && !s.error;
    const prepare = async () => {
      ensureReady(s);
      const { result, scope } = await s.client.call('deliver', { query });
      if (!current()) throw Error('Index changed. Preview again.');
      return { scope, text: contextText(result) };
    };
    const preview = await prepare();
    if (!preview.text) return ui.showInformationMessage('No current matches. Nothing copied.');
    const bytes = Buffer.byteLength(preview.text);
    s.manual = 'Prepared · ' + bytes + ' bytes';
    notify();
    const answer = await ui.showInformationMessage(
      'Review before copying ' +
        bytes +
        ' bytes to the system clipboard. Paste into a vendor chat only if safe to share.',
      { modal: true, detail: preview.text },
      'Copy context',
    );
    if (answer !== 'Copy context' || !valid(s)) return;
    s.manual = null;
    notify();
    const latest = await prepare();
    if (latest.scope !== preview.scope || latest.text !== preview.text)
      throw Error('Context changed. Preview again.');
    await vscode.env.clipboard.writeText(preview.text);
    if (current()) {
      s.manual = 'Copied · no automatic send';
      notify();
    }
  });
  command('buildRecord', async (s) => {
    const record=await embedded(fs.realpathSync.native(s.folder.uri.fsPath),'local','build_record',{},()=>valid(s));
    if(await ui.showWarningMessage('Save this build as an unverified firmware proposal?',{modal:true,detail:record.body},'Save proposal')!=='Save proposal'||!valid(s))return;
    const fresh=await embedded(fs.realpathSync.native(s.folder.uri.fsPath),'local','build_record',{},()=>valid(s));
    if(fresh.path!==record.path||fresh.body!==record.body)throw Error('Build changed. Review again.');
    s.panel=await s.client.call('write',{action:'create',kind:'firmware',origin:'human',body:record.body,paths:[record.path]});
    notify();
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
      s.manual = null;
      for (const a of Object.values(s.agents)) a.result = null;
      s.results = null;
      notify();
    }
  });

  async function bind(s, agent) {
    const state = (s.agents[agent] = {});
    try {
      const connection = await connect({
        embedded,
        windowId,
        root: s.folder.uri.fsPath,
        storage,
        agent,
        client: s.client,
        ready: () => !s.scanning && !s.timer,
        active: () => valid(s) && s.agents[agent] === state && !s.cleared && !s.error,
        observe: ({ event, result, panel }) => {
          if (!valid(s) || s.agents[agent] !== state) return;
          if (panel) {
            s.panel = panel;
            s.manual = null;
            s.results = null;
          }
          if (event) {
            state.event = event;
            state.result = result;
            if (event.status === 'retrieved') state.success = event.at;
          }
          notify();
        },
      });
      if (!valid(s) || s.agents[agent] !== state) {
        connection?.dispose();
        return;
      }
      state.connection = connection;
      state.client = s.client;
    } catch {
      state.error = 'Failed · check registration';
    }
    notify();
  }
  function inspector(s) {
    const entries = agents.map((agent) => {
      const a = s.agents[agent] || {};
      const e = a.event;
      const label = agent === 'claude' ? 'Claude Code' : 'Antigravity';
      // Versioned fixture results only. No vendor transcript access.
      const trial = experiments[agent];
      const experiment = item(
        'M3 experiment · v' + trial.version,
        trial.exact + '/' + trial.trials + ' exact via ' + (trial.mode === 'hook' ? 'hook' : 'MCP'),
      );
      experiment.tooltip =
        'Historical blinded fixture, initial and updated values. See M3_REPORT.md. ' +
        'A successful lookup alone does not verify model use in this conversation.';
      const children = [
        item(
          'Automatic hook · experimental',
          a.connection && !a.connection.mcpOnly
            ? (agent === 'claude' ? 'UserPromptSubmit' : 'PreInvocation') + ' · registered locally'
            : 'Off',
        ),
        item(
          'Agent-driven MCP',
          a.connection?.mcpOnly
            ? 'Read-only · explicit request'
            : a.connection?.fallback
              ? 'Advisory rule'
              : a.connection?.feedback
                ? 'Configured'
                : 'Off',
        ),
        item('Last lookup', e ? (e.mode === 'hook' ? 'Hook' : 'MCP') + ' · ' + e.status : 'None observed'),
        item('Context prepared', a.result?.items.length ? e.bytes + ' bytes' : 'No current preview'),
        item('Model use', 'Unverified for this session'),
        experiment,
      ];
      if (a.connection) {
        children.push(item('Proposal tool', a.connection.feedback ? 'Enabled' : 'Off'));
      }
      if (e) {
        children.push(
          item(
            e.mode === 'hook' ? 'Local hook result' : 'Local MCP result',
            e.status + ' · ' + e.bytes + ' bytes',
          ),
        );
        children.push(
          item('Last successful retrieval', a.success ? new Date(a.success).toLocaleString() : 'None'),
        );
        if (e.elapsedMs !== undefined) children.push(item('Retrieval time', e.elapsedMs + ' ms'));
        if (e.stale !== undefined)
          children.push(
            item('Stale records excluded', String(e.stale) + ' · ' + e.excluded + ' additional mismatches'),
          );
        for (const row of a.result?.items || []) {
          if (row.verified)
            children.push(
              item(
                row.kind + ' · ' + row.verified.slice(0, 90),
                'Reviewed',
                row.sources.map((p) => ref(s, { path: p })),
              ),
            );
          else children.push(ref(s, row));
        }
      }
      return item(
        label,
        a.error || (!a.connection ? 'Off' : e ? e.mode + ' · ' + e.status : 'Configured · no retrieval'),
        children,
      );
    });
    const manual = item('Manual retrieval', s.manual || 'Preview task context…');
    manual.command = {
      command: 'crystal.brain.manual',
      title: 'Preview Task Context for Manual Sharing',
      arguments: [s.folder.uri.toString()],
    };
    entries.unshift(manual);
    const pending = s.panel.notes.filter((n) => n.origin === 'agent' && n.status === 'proposal');
    entries.push(
      item(
        'Agent proposals',
        String(pending.length) + ' in latest records',
        pending.map((n) =>
          item(
            n.kind + ' · ' + n.body.slice(0, 90),
            'Needs review',
            n.sources.map((r) => ref(s, r)),
          ),
        ),
      ),
    );
    return item('Context Inspector', 'Local retrieval', entries);
  }
  command('agents', async (s) => {
    const choice = await ui.showQuickPick(
      agents.map((agent) => ({
        agent,
        label: agent === 'claude' ? 'Claude Code' : 'Antigravity',
        description: s.agents[agent]?.connection ? 'Enabled' : 'Off',
      })),
      { title: 'Configure agent context for ' + s.folder.name },
    );
    if (!choice) return;
    const agent = choice.agent;
    const enable = !fs.existsSync(descriptor(storage, s.folder.uri.fsPath, agent));
    let embeddedMode = false, mcpOnly = false,
      fallback = false,
      feedback = false;
    if (enable) {
      const mode = await ui.showQuickPick(
        [
          'Read-only MCP only',
          'Embedded MCP + Brain',
          'Experimental hook only',
          'Experimental hook and MCP rule',
          'Experimental hook, MCP rule and reviewed proposals',
        ],
        { title: 'Select integration mode' },
      );
      if (!mode) return;
      embeddedMode = mode === 'Embedded MCP + Brain';
      mcpOnly = mode === 'Read-only MCP only' || embeddedMode;
      fallback = mode.includes('MCP rule');
      feedback = mode.endsWith('proposals');
    }
    const action = enable ? 'Enable' : 'Disable';
    const detail = enable
      ? 'Only this trusted folder, including future visits. Bounded project references may reach the selected provider. ' +
        (embeddedMode ? 'Shares board and library inventory, firmware configuration and diagnostics. Builds, serial excerpts and proposals need local review. No hardware writes. ' : mcpOnly
          ? 'Adds a read-only workspace MCP server. Leaves hooks and rules untouched. '
          : 'Experimental project hooks will read the current request locally. Delivery is unverified. ') +
        (fallback
          ? agent === 'claude'
            ? 'Adds workspace MCP and a Claude rule. '
            : 'Adds workspace MCP and a new GEMINI.md or modular rule if that file exists. '
          : '') +
        (feedback ? 'Allows unverified proposals. ' : '') +
        'Configuration files include local paths. Keep them out of version control.'
      : 'Revoke this folder grant and remove matching Crystal entries. Restart the vendor session to unload cached settings.';
    if (
      (await ui.showWarningMessage(
        action + ' ' + choice.label + ' in ' + s.folder.uri.fsPath + '?',
        { modal: true, detail },
        action,
      )) !== action ||
      !valid(s)
    )
      return;
    const node = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'nodejs', 'node.exe');
    s.agents[agent]?.connection?.dispose();
    s.agents[agent] = {};
    notify();
    configure({ root: s.folder.uri.fsPath, storage, agent, node, enable, feedback, fallback, mcpOnly, embedded:embeddedMode });
    await bind(s, agent);
    ui.showInformationMessage('Crystal integration updated. Reload this window and review vendor prompts.');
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
    const bridge = serve(key, async (name, params) => {
      if (s.share !== bridge) throw Error('Not available');
      ensureReady(s);
      const result = await s.client.call('query', { name, params });
      if (s.share !== bridge) throw Error('Not available');
      ensureReady(s);
      return result;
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
  // Both surfaces share the same folder grants, observations and review state.
  return {
    ...provider,
    async queryJcode(root, name, params) {
      const s = [...roots.values()].find(item =>
        require('./brain/scope.cjs').canonical(item.folder.uri.fsPath) === root);
      if (!s || !valid(s)) throw Error();
      ensureReady(s);
      const result = await s.client.call('query', { name, params });
      if (!valid(s)) throw Error();
      ensureReady(s);
      return result;
    },
    getChildren(t) {
      if (t || !ws.isTrusted || !roots.size) return provider.getChildren(t);
      const entries = (s) => (s.panel ? inspector(s).children : rows(s));
      if (roots.size === 1) return entries(roots.values().next().value);
      return [...roots.values()].map((s) => item(s.folder.name, '', entries(s), true));
    },
  };
}
module.exports = { install };
