'use strict';
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { providers, modelId } = require('./providers.cjs');
const { serveBridge, supportsVision } = require('./agents-bridge.cjs');
const { pixels } = require('./agents-images.cjs');
const { hostTools } = require('./tools.cjs');
const runtime = require('./runtime.cjs');
const { hash, secret, safeFile } = require('../brain/scope.cjs');
const { captureProject } = require('./project.cjs');
let cachedChatHtml;
const chatHtml = () => (cachedChatHtml ??= fs.readFileSync(path.join(__dirname, 'chat.html'), 'utf8'));
function isValidSessionRow(row) {
  return (
    !!row &&
    typeof row === 'object' &&
    typeof row.uid === 'string' &&
    row.uid.length > 0 &&
    typeof row.provider === 'string' &&
    typeof row.model === 'string' &&
    Number.isFinite(row.time)
  );
}

function install(context, inspector, embedded, checkpoint, opts = {}) {
  const idleMs = Number.isFinite(opts.idleMs) && opts.idleMs > 0 ? opts.idleMs : 120000;
  const v = require('vscode'),
    { window: w, workspace: ws } = v;
  const profiles = providers(context, w);
  const { canonical } = require('../brain/scope.cjs');
  const matchesFolder = (requestedRoot) => {
    const f = ws.workspaceFolders?.[0];
    if (!f || v.env.remoteName || ws.workspaceFolders?.length !== 1 || f.uri.scheme !== 'file') return false;
    try {
      const actual = canonical(f.uri.fsPath);
      const target = canonical(requestedRoot);
      return process.platform === 'win32' ? actual.toLowerCase() === target.toLowerCase() : actual === target;
    } catch {
      return false;
    }
  };
  const bridge =
    ['file', 'vscode-userdata'].includes(context.globalStorageUri?.scheme) &&
    path.isAbsolute(context.globalStorageUri.fsPath) &&
    !context.globalStorageUri.authority
      ? serveBridge({
          storageDir: context.globalStorageUri.fsPath,
          profiles,
          getWorkspaceInfo(requestedRoot) {
            if (!matchesFolder(requestedRoot)) return { active: false };
            const f = ws.workspaceFolders[0];
            return {
              active: true,
              trusted: !!ws.isTrusted,
              dirtyFiles: ws.textDocuments
                .filter((d) => d.isDirty && d.uri.scheme === 'file')
                .map((d) => d.uri.fsPath),
              exclude: ws.getConfiguration('crystal.brain', f.uri).get('exclude', []),
            };
          },
          async queryBrain(requestedRoot, name, args) {
            if (!matchesFolder(requestedRoot) || !ws.isTrusted) throw Error('Untrusted');
            return inspector.queryJcode(canonical(requestedRoot), name, args);
          },
          async scanSnapshot(requestedRoot) {
            if (!matchesFolder(requestedRoot) || !ws.isTrusted || typeof checkpoint !== 'function')
              throw Error('Snapshot unavailable');
            await checkpoint();
            return { handled: true };
          },
          async commitSnapshot(requestedRoot, rows) {
            if (!matchesFolder(requestedRoot) || !ws.isTrusted || typeof checkpoint?.commit !== 'function')
              throw Error('Snapshot unavailable');
            const batch = await checkpoint.commit(rows, () => matchesFolder(requestedRoot) && !!ws.isTrusted);
            return { handled: true, batch };
          },
        })
      : undefined;
  if (bridge) context.subscriptions.push(bridge);
  const root = () => {
    const f = ws.workspaceFolders?.[0];
    if (
      !ws.isTrusted ||
      v.env.remoteName ||
      ws.workspaceFolders?.length !== 1 ||
      f.uri.scheme !== 'file' ||
      context.storageUri?.scheme !== 'file' ||
      !['file', 'vscode-userdata'].includes(context.globalStorageUri?.scheme) ||
      !path.isAbsolute(context.globalStorageUri.fsPath) ||
      context.globalStorageUri.authority
    )
      return;
    return f.uri.fsPath;
  };
  const panels = new Set();
  let closing = Promise.resolve(),
    sequence = 0;
  const dispose = () => {
    for (const item of panels) item.panel.dispose();
  };
  async function manage() {
    try {
      await profiles.manage();
    } catch {
      void w.showWarningMessage('Could not save the provider. Check secure storage.');
    }
  }
  const onProfilesChanged = profiles.onChange(() => {
    for (const item of panels) item.choices();
  });
  context.subscriptions.push(
    onProfilesChanged,
    v.commands.registerCommand('crystal.jcode.providers', manage),
    ws.onDidChangeWorkspaceFolders(dispose),
    { dispose: dispose },
  );

  async function chat(draft = '', column = v.ViewColumn.Active) {
    const binding = captureProject(root);
    if (!binding) {
      void w.showWarningMessage('Open one trusted local project to use Custom Providers.');
      return false;
    }
    const project = binding.root;
    const storage = path.join(context.storageUri.fsPath, 'jcode', hash(project));
    const relative = path.relative(project, storage);
    if (!relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)) return false;
    const isSide = column === v.ViewColumn.Beside;
    const panel = w.createWebviewPanel(
      'crystal.jcode',
      (isSide ? 'Side Chat · ' : 'Custom Provider · ') + ++sequence,
      column,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [],
      },
    );
    const web = panel.webview;
    const stateKey = 'crystal.jcode.sessions.' + hash(project);
    // Two trusted windows can represent one folder with distinct workspace IDs.
    // Share only new session references within this profile and exact directory
    // identity. Keep c-30 state and per-workspace M9 references in place.
    const scope = binding.storageKey;
    const prefix = 'crystal.jcode.project.' + scope + '.';
    const shared = path.join(context.globalStorageUri.fsPath, 'jcode', scope);
    const rows = () => {
      const localRows = context.workspaceState.get(stateKey, []);
      const seen = new Set();
      const merged = [
        ...(Array.isArray(localRows) ? localRows : []),
        ...context.globalState
          .keys()
          .filter((k) => k.startsWith(prefix))
          .map((k) => context.globalState.get(k))
          .filter((r) => r?.shared === true),
      ].filter((r) => isValidSessionRow(r) && !seen.has(r.uid) && seen.add(r.uid));
      return merged.sort((a, b) => b.time - a.time);
    };
    const self = { panel, busy: false, choices, reset };
    panels.add(self);
    let turn,
      denied = false;
    const changes = new Map();
    const notify = (text, summary = false) => post({ type: summary ? 'summary' : 'status', text });
    const changed = (row) => {
      changes.set(row.batch + '|' + row.file, row);
      post({ type: 'changed', row });
    };
    let engine,
      selected,
      controller,
      browserListener,
      attachment,
      idleTimer,
      generation = 0,
      stopping = false;
    const clearIdle = () => {
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = undefined;
      }
    };
    const scheduleIdle = () => {
      clearIdle();
      if (!engine || self.busy) return;
      idleTimer = setTimeout(() => {
        idleTimer = undefined;
        if (!engine || self.busy || !valid()) return;
        const old = engine;
        engine = undefined;
        controller?.dispose();
        browserListener?.dispose();
        controller = browserListener = undefined;
        closing = Promise.all([closing, old.close()]).then(() => {});
      }, idleMs);
      idleTimer.unref?.();
    };
    const valid = () => panels.has(self) && binding.isCurrent();
    const post = (data) => {
      if (valid()) void web.postMessage(data);
    };
    function choices() {
      const options = profiles.all().map((p) => ({
        ...p,
        visionModels: (p.models || []).filter((id) => supportsVision(id, p)),
      }));
      post({
        type: 'choices',
        options,
        rows: rows().filter((row) =>
          options.some((p) => p.id === row.provider && p.models.includes(row.model)),
        ),
        selected: selected?.uid,
        root: path.basename(project),
      });
    }
    async function reset() {
      clearIdle();
      generation++;
      turn?.abort();
      changes.clear();
      const old = engine;
      engine = selected = attachment = undefined;
      controller?.dispose();
      browserListener?.dispose();
      controller = browserListener = undefined;
      closing = Promise.all([closing, old?.close()]).then(() => {});
      await closing;
      post({ type: 'reset' });
      choices();
    }
    const viewStateListener = panel.onDidChangeViewState(() => {
      if (!self.busy && engine) scheduleIdle();
    });
    let messageListener;
    panel.onDidDispose(() => {
      clearIdle();
      viewStateListener?.dispose?.();
      messageListener?.dispose?.();
      panels.delete(self);
      void reset();
    });
    const refuse = () => {
      denied = true;
      notify('Permission denied. Further actions blocked for this turn.');
    };
    const approve = async (action, detail) => {
      const current = turn;
      if (!valid() || stopping || denied || !current || current.signal.aborted) return false;
      notify('Waiting for approval · ' + action);
      const ok = await w.showWarningMessage('Jcode · ' + action + '?', { modal: true, detail }, 'Allow once');
      if (!valid() || stopping || current !== turn || current.signal.aborted || denied) return false;
      if (ok !== 'Allow once') {
        refuse();
        return false;
      }
      notify('Running · ' + action);
      return true;
    };
    async function start(provider, model, row, reattach = false) {
      const p = profiles.all().find((i) => i.id === provider);
      if (!p || !modelId(model) || !p.models.includes(model)) throw Error();
      const key = await profiles.credential(p);
      const token = ++generation;
      const live = () => valid() && token === generation && !stopping;
      const allowed = () => live() && !stopping && !denied;
      if (!allowed()) throw Error();
      controller?.dispose();
      browserListener?.dispose();
      controller = browserListener = undefined;
      if (w.openBrowserTab && w.onDidCloseBrowserTab) {
        controller = require('../browser-tools.cjs').controller({
          open: (url) => w.openBrowserTab(url, { viewColumn: v.ViewColumn.Beside, preserveFocus: true }),
          allowed,
          approve,
        });
        browserListener = w.onDidCloseBrowserTab(controller.closed);
      }
      const tools = hostTools({
        root: project,
        storage,
        valid: () => allowed() && !!turn && !turn.signal.aborted,
        notify,
        changed,
        denied: refuse,
        signal: () => turn?.signal,
        key,
        checkpoint,
        web: controller,
        embedded,
        brain: (name, args) => inspector.queryJcode(project, name, args),
        dirty: (file) =>
          ws.textDocuments.some((d) => d.isDirty && d.uri.fsPath.toLowerCase() === file.toLowerCase()),
        exclude: () => ws.getConfiguration('crystal.brain', ws.workspaceFolders[0].uri).get('exclude', []),
        approve,
      });
      const uid = row?.uid || crypto.randomUUID();
      const sharedSession = !row || row.shared === true;
      const home = runtime.stateDirectory(sharedSession ? shared : storage, uid);
      const within = path.relative(project, home);
      if (!within.startsWith('..' + path.sep) && !path.isAbsolute(within)) throw Error();
      await closing;
      let instance;
      try {
        instance = await runtime.open({
          home,
          profile: p,
          model,
          key,
          id: row?.id,
          tools,
          valid: live,
          onReconnect: () => notify('Reconnecting to saved session…'),
        });
        if (!allowed()) {
          await instance.close();
          throw Error();
        }
      } catch (err) {
        controller?.dispose();
        browserListener?.dispose();
        controller = browserListener = undefined;
        throw err;
      }
      engine = instance;
      selected = { uid, id: engine.id, provider, model, time: Date.now(), shared: sharedSession };
      if (sharedSession) await context.globalState.update(prefix + uid, selected);
      else
        await context.workspaceState.update(stateKey, [
          selected,
          ...rows().filter((r) => !r.shared && r.uid !== uid),
        ]);
      for (const item of panels) item.choices();
      if (row && !reattach)
        for (const change of context.workspaceState.get('crystal.jcode.changes.' + uid, [])) changed(change);
      if (row && !reattach) post({ type: 'history', rows: engine.history });
    }
    messageListener = web.onDidReceiveMessage(async (m) => {
      if (!valid() || !m) return;
      if (m.action === 'ready') {
        choices();
        post({ type: 'draft', text: draft });
        draft = '';
        return;
      }
      if (m.action === 'fetch_models') {
        if (!panel.visible || self.busy || typeof m.provider !== 'string' || !m.provider) return;
        post({ type: 'discovery', state: 'loading', provider: m.provider });
        const res = await profiles.fetchModels(m.provider);
        post({
          type: 'discovery',
          state: res.ok ? 'ok' : 'error',
          provider: m.provider,
          code: res.code,
          message: res.ok ? 'Fetched ' + res.count + ' models.' : res.message,
        });
        return;
      }
      if (m.action === 'add_model') {
        if (!panel.visible || self.busy || typeof m.provider !== 'string' || !m.provider) return;
        const res = await profiles.addManualModel(m.provider, m.model);
        if (res.ok) {
          post({
            type: 'discovery',
            state: 'ok',
            provider: m.provider,
            selectedModel: res.model,
            message: 'Added model ' + res.model + '.',
          });
        } else {
          post({
            type: 'discovery',
            state: 'error',
            provider: m.provider,
            code: res.code,
            message: res.message,
          });
        }
        return;
      }
      if (!panel.visible) return;
      if (m.action === 'open_file' && typeof m.path === 'string') {
        const rel = m.path.replaceAll('\\', '/').replace(/^\.\//, '');
        const excl = ws.getConfiguration('crystal.brain', ws.workspaceFolders?.[0]?.uri).get('exclude', []);
        const info = safeFile(project, rel, excl);
        if (!info) {
          post({ type: 'status', text: 'File not found or outside workspace: ' + rel.slice(0, 80) });
          return;
        }
        const line = Number.isInteger(m.line) && m.line > 0 ? m.line - 1 : 0;
        const pos = new v.Position(line, 0);
        const col = panel.viewColumn === v.ViewColumn.Beside ? v.ViewColumn.One : v.ViewColumn.Beside;
        await w.showTextDocument(v.Uri.file(info.full), {
          viewColumn: col,
          preserveFocus: false,
          selection: new v.Range(pos, pos),
        });
        return;
      }
      if (m.action === 'cancel' && self.busy) {
        stopping = true;
        turn?.abort();
        notify('Stopping…');
        await engine?.cancel();
        return;
      }
      if (m.action === 'queue' && self.busy) {
        if (typeof m.text !== 'string' || !m.text.trim() || m.text.length > 24000) return;
        if (
          secret.test(m.text) ||
          (process.env.VILAO_API_KEY && m.text.includes(process.env.VILAO_API_KEY))
        ) {
          post({ type: 'status', text: 'Remove possible credentials from your queued message.' });
          return;
        }
        if (!engine || typeof engine.queue !== 'function') return;
        try {
          await engine.queue(m.text.trim());
          post({ type: 'queued', text: m.text.trim() });
        } catch {
          post({ type: 'status', text: 'Could not queue message for active turn.' });
        }
        return;
      }
      if (self.busy) return;
      if (m.action === 'manage') return manage();
      if (m.action === 'new') return chat();
      if (m.action === 'open_changed') {
        const row = changes.get(m.batch + '|' + m.file);
        if (row) {
          const excl = ws.getConfiguration('crystal.brain', ws.workspaceFolders?.[0]?.uri).get('exclude', []);
          const info = safeFile(project, row.file, excl);
          if (info) {
            const col = panel.viewColumn === v.ViewColumn.Beside ? v.ViewColumn.One : v.ViewColumn.Beside;
            await w.showTextDocument(v.Uri.file(info.full), { viewColumn: col, preserveFocus: false });
          }
        }
        return;
      }
      if (m.action === 'diff' || m.action === 'rollback') {
        const row = changes.get(m.batch + '|' + m.file);
        if (row) await checkpoint.review(row.batch, row.file, m.action);
        return;
      }
      self.busy = true;
      denied = false;
      stopping = false;
      post({ type: 'busy', value: true });
      try {
        if (m.action === 'clear') return await reset();
        if (m.action === 'compact') {
          if (!selected) return;
          clearIdle();
          if (!engine) await start(selected.provider, selected.model, selected, true);
          if (!engine || typeof engine.compact !== 'function') return;
          notify('Compacting session context…');
          const res = await engine.compact();
          post({ type: 'status', text: res.message || 'Context compacted' });
          return;
        }
        if (m.action === 'resume') {
          const row = rows().find((r) => r.uid === m.uid);
          if (!row) return;
          await reset();
          await start(row.provider, row.model, row);
          post({ type: 'status', text: 'Restored' });
          return;
        }
        if (m.action === 'review') return await v.commands.executeCommand('crystal.snapshots.focus');
        if (m.action === 'attach') {
          if (attachment) {
            attachment = undefined;
            post({ type: 'image' });
            return;
          }
          const targetProv = profiles.all().find((p) => p.id === (selected?.provider || m.provider));
          const targetModel = selected?.model || m.model;
          if (!targetModel || !supportsVision(targetModel, targetProv)) {
            post({ type: 'status', text: 'Selected model does not support image attachments.' });
            return;
          }
          const [file] =
            (await w.showOpenDialog({
              canSelectMany: false,
              filters: { Images: ['png', 'jpg', 'jpeg', 'webp'] },
            })) || [];
          if (!file || file.scheme !== 'file') return;
          const stat = fs.lstatSync(file.fsPath);
          const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }[
            path.extname(file.fsPath).slice(1).toLowerCase()
          ];
          if (!mime || !stat.isFile() || stat.size > 4 * 1024 * 1024) {
            post({ type: 'status', text: 'Choose an image up to 4 MB.' });
            return;
          }
          try {
            const rawB64 = (await fs.promises.readFile(file.fsPath)).toString('base64');
            attachment = await pixels(rawB64, mime);
            post({ type: 'image', name: path.basename(file.fsPath) });
          } catch {
            post({ type: 'status', text: 'Invalid or unsupported image.' });
          }
          return;
        }
        if (m.action !== 'send' || typeof m.text !== 'string' || !m.text.trim() || m.text.length > 24000)
          return;
        if (
          secret.test(m.text) ||
          (process.env.VILAO_API_KEY && m.text.includes(process.env.VILAO_API_KEY))
        ) {
          post({ type: 'status', text: 'Remove possible credentials from your message.' });
          return;
        }
        const sendProv = profiles.all().find((p) => p.id === (selected?.provider || m.provider));
        const sendModel = selected?.model || m.model;
        if (attachment && !supportsVision(sendModel, sendProv)) {
          attachment = undefined;
          post({ type: 'image' });
          post({ type: 'status', text: 'Selected model does not support image attachments.' });
          return;
        }
        clearIdle();
        turn = new AbortController();
        if (!engine && selected) await start(selected.provider, selected.model, selected, true);
        if (!engine) await start(m.provider, m.model);
        if (!valid() || stopping || selected.provider !== m.provider || selected.model !== m.model) return;
        await checkpoint();
        if (!valid() || stopping) return;
        const images = attachment ? [attachment] : [];
        attachment = undefined;
        post({ type: 'user', text: m.text });
        const turnStarted = Date.now();
        const rates = profiles.pricing(selected.provider, selected.model);
        const status = await engine.send(m.text, images, (e) =>
          post(e.type === 'token_usage' ? { ...e, rates } : e),
        );
        if (stopping || status === 'Cancelled') throw Error('Cancelled');
        await checkpoint();
        if (status === 'Complete' && !denied) {
          if (images.length) await profiles.markVisionVerified(selected.provider, selected.model);
          else await profiles.markVerified(selected.provider, selected.model);
        }
        post({ type: 'status', text: denied ? 'Permission denied' : status, elapsedMs: Date.now() - turnStarted });
      } catch (e) {
        turn?.abort();
        const error = stopping ? 'Cancelled' : runtime.failure(e);
        if (engine || controller) {
          generation++;
          await engine?.close();
          engine = undefined;
          controller?.dispose();
          browserListener?.dispose();
          controller = browserListener = undefined;
        }
        post({ type: 'status', text: error, disconnected: true });
        choices();
      } finally {
        turn?.abort();
        turn = undefined;
        if (selected && changes.size)
          await context.workspaceState
            .update('crystal.jcode.changes.' + selected.uid, [...changes.values()].slice(-100))
            .then(
              () => {},
              () => {},
            );
        self.busy = false;
        stopping = false;
        post({ type: 'busy', value: false });
        scheduleIdle();
      }
    });
    web.html = chatHtml().replaceAll('%nonce%', crypto.randomBytes(20).toString('hex'));
    return true;
  }
  return {
    chat,
    close: async () => {
      bridge?.dispose();
      dispose();
      await closing;
    },
  };
}
module.exports = { install };
