'use strict';
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { providers, modelId } = require('./providers.cjs');
const { hostTools } = require('./tools.cjs');
const runtime = require('./runtime.cjs');
const { canonical, hash, secret } = require('../brain/scope.cjs');

function install(context, inspector, embedded, checkpoint) {
  const v = require('vscode'),
    { window: w, workspace: ws } = v;
  const profiles = providers(context, w);
  const root = () => {
    const f = ws.workspaceFolders?.[0];
    if (
      !ws.isTrusted ||
      v.env.remoteName ||
      ws.workspaceFolders?.length !== 1 ||
      f.uri.scheme !== 'file' ||
      context.storageUri?.scheme !== 'file'
    )
      return;
    return canonical(f.uri.fsPath);
  };
  let active,
    closing = Promise.resolve();
  async function manage() {
    if (active?.busy) return;
    try {
      await profiles.manage();
      await active?.reset();
    } catch {
      void w.showWarningMessage('Could not save the provider. Check secure storage.');
    }
  }
  context.subscriptions.push(
    v.commands.registerCommand('crystal.jcode.providers', manage),
    ws.onDidChangeWorkspaceFolders(() => active?.panel.dispose()),
    { dispose: () => active?.panel.dispose() },
  );

  async function chat(draft = '') {
    const project = root();
    if (!project) {
      void w.showWarningMessage('Open one trusted local project to use Custom Providers.');
      return false;
    }
    if (active) {
      active.panel.reveal();
      if (draft) {
        void w.showInformationMessage('Finish the current chat before opening another draft.');
        return false;
      }
      return true;
    }
    const storage = path.join(context.storageUri.fsPath, 'jcode', hash(project));
    const relative = path.relative(project, storage);
    if (!relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)) return false;
    const panel = w.createWebviewPanel('crystal.jcode', 'Custom Provider', v.ViewColumn.Active, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [],
    });
    const web = panel.webview;
    const stateKey = 'crystal.jcode.sessions.' + hash(project);
    const rows = () => context.workspaceState.get(stateKey, []);
    const self = (active = { panel, busy: false, reset });
    let engine,
      selected,
      controller,
      browserListener,
      attachment,
      generation = 0,
      stopping = false;
    const valid = () => active === self && root() === project;
    const post = (data) => {
      if (valid()) void web.postMessage(data);
    };
    function choices() {
      const options = profiles.all();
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
      generation++;
      const old = engine;
      engine = selected = attachment = undefined;
      controller?.dispose();
      browserListener?.dispose();
      closing = Promise.all([closing, old?.close()]).then(() => {});
      await closing;
      post({ type: 'reset' });
      choices();
    }
    panel.onDidDispose(() => {
      if (active === self) active = undefined;
      void reset();
    });
    const approve = async (action, detail) =>
      valid() &&
      !stopping &&
      (await w.showWarningMessage('Jcode · ' + action + '?', { modal: true, detail }, 'Allow once')) ===
        'Allow once' &&
      valid() &&
      !stopping;
    async function start(provider, model, row) {
      const p = profiles.all().find((i) => i.id === provider);
      if (!p || !modelId(model) || !p.models.includes(model)) throw Error();
      const key = await profiles.credential(p);
      const token = ++generation;
      const live = () => valid() && token === generation;
      const allowed = () => live() && !stopping;
      if (!allowed()) throw Error();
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
        valid: allowed,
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
      const home = runtime.stateDirectory(storage, uid);
      const within = path.relative(project, home);
      if (!within.startsWith('..' + path.sep) && !path.isAbsolute(within)) throw Error();
      await closing;
      const instance = await runtime.open({ home, profile: p, model, key, id: row?.id, tools, valid: live });
      if (!allowed()) {
        await instance.close();
        throw Error();
      }
      engine = instance;
      selected = { uid, id: engine.id, provider, model, time: Date.now() };
      await context.workspaceState.update(stateKey, [selected, ...rows().filter((r) => r.uid !== uid)]);
      choices();
      if (row) post({ type: 'history', rows: engine.history });
    }
    web.onDidReceiveMessage(async (m) => {
      if (!valid() || !m) return;
      if (m.action === 'ready') {
        choices();
        post({ type: 'draft', text: draft });
        draft = '';
        return;
      }
      if (!panel.active) return;
      if (m.action === 'cancel' && self.busy) {
        stopping = true;
        await engine?.cancel();
        return;
      }
      if (self.busy) return;
      if (m.action === 'manage') return manage();
      self.busy = true;
      stopping = false;
      post({ type: 'busy', value: true });
      try {
        if (m.action === 'new') return await reset();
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
          attachment = [mime, (await fs.promises.readFile(file.fsPath)).toString('base64')];
          post({ type: 'image', name: path.basename(file.fsPath) });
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
        if (!engine) await start(m.provider, m.model);
        if (!valid() || stopping || selected.provider !== m.provider || selected.model !== m.model) return;
        await checkpoint();
        if (!valid() || stopping) return;
        const images = attachment ? [attachment] : [];
        attachment = undefined;
        post({ type: 'user', text: m.text });
        const status = await engine.send(m.text, images, post);
        await checkpoint();
        post({ type: 'status', text: status });
      } catch (e) {
        const error = stopping ? 'Cancelled' : runtime.failure(e);
        if (engine || controller) {
          generation++;
          await engine?.close();
          engine = undefined;
          controller?.dispose();
          browserListener?.dispose();
        }
        post({ type: 'status', text: error, disconnected: true });
      } finally {
        self.busy = false;
        stopping = false;
        post({ type: 'busy', value: false });
      }
    });
    const html = fs.readFileSync(path.join(__dirname, 'chat.html'), 'utf8');
    web.html = html.replaceAll('%nonce%', crypto.randomBytes(20).toString('hex'));
    return true;
  }
  return {
    chat,
    close: async () => {
      active?.panel.dispose();
      await closing;
    },
  };
}
module.exports = { install };
