'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { canonical, secret, hash } = require('./brain/scope.cjs');
let cachedArduinoHtml, modArduino, modFw, modManager, modSerial, modEmbeddedTools;
const getArduino = () => (modArduino ??= require('./arduino.cjs'));
const getFw = () => (modFw ??= require('./firmware.cjs'));
const getManager = () => (modManager ??= require('./embedded-manager.cjs'));
const getSerial = () => (modSerial ??= require('./serial.cjs'));
const getEmbeddedTools = () => (modEmbeddedTools ??= require('./embedded-tools.cjs'));
function projectSettings(state, root) {
  const key = 'crystal.embedded.' + hash(root);
  return {
    read: () => state.get(key, { baud: 115200, options: {} }),
    write: (config) => state.update(key, config),
  };
}
function install(context) {
  const v = require('vscode'),
    { window: w, workspace: ws, commands } = v;
  const own = (...items) => context.subscriptions.push(...items);
  const out = w.createOutputChannel('Crystal Embedded');
  const problems = v.languages.createDiagnosticCollection('Crystal Embedded');
  const change = new v.EventEmitter();
  let log,
    busy = false,
    last,
    devices = [],
    watch,
    scanning = false,
    visible = false,
    disposed = false,
    serialMonitor,
    toolBridge;
  const ensureLog = () => (log ??= new (getSerial().BufferLog)());
  const ensureMonitor = () =>
    (serialMonitor ??= getSerial().createMonitor({
      vscode: v,
      dirname: __dirname,
      root,
      config,
      save,
      log: ensureLog(),
      confirm,
      selectPort,
      checkPort,
      exclusive,
      onChange: () => change.fire(),
      fail,
    }));
  const root = () => {
    const f = ws.workspaceFolders?.[0];
    if (
      disposed ||
      !ws.isTrusted ||
      v.env.remoteName ||
      ws.workspaceFolders?.length !== 1 ||
      f.uri.scheme !== 'file'
    )
      throw Error('Open one trusted local project.');
    return canonical(f.uri.fsPath);
  };
  const config = () => projectSettings(context.workspaceState, root()).read();
  const save = async (patch) => {
    if (!patch) return;
    const store = projectSettings(context.workspaceState, root());
    await store.write({ ...store.read(), ...patch });
    if ('sketch' in patch || 'fqbn' in patch || 'options' in patch) {
      last = undefined;
      problems.clear();
    }
    change.fire();
    serialMonitor?.display();
  };
  const confirm = async (message, detail, action) =>
    (await w.showWarningMessage(message, { modal: true, detail }, action)) === action;
  async function exclusive(fn) {
    if (busy) throw Error('Another build or configuration task is running.');
    busy = true;
    change.fire();
    try {
      return await fn();
    } finally {
      busy = false;
      change.fire();
    }
  }
  async function scan() {
    if (scanning || busy || disposed) return;
    scanning = true;
    try {
      const folder = root();
      const { home } = getArduino();
      if (
        !fs.existsSync(path.join(home, 'data', 'package_index.json')) ||
        !fs.existsSync(path.join(home, 'data', 'package_esp32_index.json'))
      ) {
        await exclusive(actions.setup);
      }
      const found = await getFw().devices();
      if (folder !== root()) return;
      if (JSON.stringify(devices) !== JSON.stringify(found)) {
        devices = found;
        change.fire();
      }
    } catch (e) {
      clearInterval(watch);
      out.appendLine(e.message);
      w.showWarningMessage('Board discovery stopped. Check Embedded output and run Setup / refresh indexes.');
    } finally {
      scanning = false;
    }
  }
  async function selectPort() {
    if (serialMonitor?.connected()) throw Error('Disconnect the monitor before changing ports.');
    devices = await getFw().devices();
    if (!devices.length) return void w.showInformationMessage('No serial devices. Connect a USB board to upload. Verify works without a port.');
    const pick = await w.showQuickPick(
      devices.map((d) => ({
        label: d.port,
        description: d.boards.map((b) => b.name).join(', ') || 'No board identified',
      })),
      { title: 'Serial port · verify physical device' },
    );
    if (pick) {
      log?.clear();
      await save({ port: pick.label });
    }
  }
  async function checkPort(port) {
    if (!port || !(await getFw().devices()).some((d) => d.port === port))
      throw Error('Select a currently connected serial port.');
  }
  async function selectSketch(create = false) {
    const folder = root();
    const fw = getFw();
    const files = create ? [] : await ws.findFiles('**/*.ino', '**/{node_modules,.git,build,.crystal-local}/**', 500);
    const entries = files
      .map((u) => path.relative(folder, u.fsPath))
      .filter((file) => {
        try {
          return !!fw.sketch(folder, file);
        } catch {
          return false;
        }
      });
    const choice = create ? 'New sketch…' : await w.showQuickPick(['New sketch…', ...entries], {
      title: 'Select a sketch · folder and file names must match',
    });
    if (!choice || root() !== folder) return;
    let file = choice;
    if (choice === 'New sketch…') {
      const name = await w.showInputBox({
        title: 'Sketch name',
        validateInput: (n) =>
          /^[a-zA-Z][a-zA-Z0-9_]{0,55}$/.test(n) ? null : 'Use letters, numbers and underscores.',
      });
      if (!name || root() !== folder) return;
      fs.mkdirSync(path.join(folder, name));
      file = path.join(name, name + '.ino');
      fs.writeFileSync(path.join(folder, file), 'void setup() {\n}\n\nvoid loop() {\n}\n', { flag: 'wx' });
    }
    await save({ sketch: file });
    await w.showTextDocument(v.Uri.file(fw.sketch(folder, file)));
  }
  async function build(upload = false, valid = () => true, signal) {
    const { run, home } = getArduino();
    const fw = getFw();
    const folder = root(),
      cfg = config(),
      file = fw.sketch(folder, cfg.sketch),
      board = fw.target(cfg);
    if (
      ws.textDocuments.some(
        (d) => d.isDirty && d.uri.scheme === 'file' && d.uri.fsPath.startsWith(folder + path.sep),
      )
    )
      throw Error('Save edited project files before compiling.');
    await fw.details(cfg, signal);
    if (upload && serialMonitor?.connected()) throw Error('Disconnect Serial Monitor before uploading.');
    if (!valid() || root() !== folder) throw Error('Workspace changed.');
    out.clear();
    out.show(true);
    out.appendLine('Compiling ' + cfg.sketch + ' · ' + board);
    problems.clear();
    last = undefined;
    const output = upload ? fs.mkdtempSync(path.join(home, 'flash-')) : undefined;
    try {
      const source = hash(await fs.promises.readFile(file));
      const result = await fw.compile(folder, cfg, (text) => out.append(text), signal, output);
      if (hash(await fs.promises.readFile(file)) !== source) throw Error('Sketch changed during compile.');
      result.sketch = cfg.sketch;
      result.source = source;
      if (!valid() || root() !== folder) throw Error('Workspace changed.');
      last = result;
      await save({
        dependencies: result.used,
        buildBoard: board,
        buildSketch: cfg.sketch,
        buildTime: result.at,
      });
      const groups = new Map();
      for (const d of result.diagnostics) {
        const location = path.join(path.dirname(file), d.file);
        if (!fs.existsSync(location)) continue;
        const r = new v.Range(d.line - 1, d.column - 1, d.line - 1, d.column);
        const list = groups.get(location) || [];
        list.push(
          new v.Diagnostic(
            r,
            d.message,
            d.severity === 'warning' ? v.DiagnosticSeverity.Warning : v.DiagnosticSeverity.Error,
          ),
        );
        groups.set(location, list);
      }
      for (const [file, items] of groups) problems.set(v.Uri.file(file), items);
      out.appendLine(result.success ? 'Verified' : 'Compilation failed');
      if (!result.success) {
        w.showErrorMessage('Compilation failed. See Crystal Embedded output.');
        return result;
      }
      if (upload) {
        await checkPort(cfg.port);
        if (
          !(await confirm(
            'Flash firmware to ' + cfg.port + '?',
            cfg.sketch +
              ' · ' +
              board +
              '\nConfirm the device and wiring. This overwrites firmware and may start physical equipment.',
            'Flash device',
          ))
        )
          return result;
        if (root() !== folder || serialMonitor?.connected() || config().port !== cfg.port)
          throw Error('Device state changed.');
        await checkPort(cfg.port);
        await run(['upload', '-b', board, '-p', cfg.port, '--input-dir', output, file], false, (text) =>
          out.append(text),
        );
        out.appendLine('Upload complete.');
      }
      return result;
    } finally {
      if (
        output &&
        path.dirname(output) === home &&
        path.basename(output).startsWith('flash-') &&
        canonical(output) === output
      )
        fs.rmSync(output, { recursive: true, force: true });
    }
  }
  function fail(e) {
    out.appendLine(String(e.message).slice(-4000));
    w.showErrorMessage(String(e.message).slice(0, 250));
  }
  const actions = {
    setup: async () => {
      await getArduino().setup();
      for (const k of ['core', 'lib']) await execute([k, 'update-index']);
      if (visible) visibility(true);
    },
    drivers: async () => {
      const { run, home, drivers, list } = getArduino();
      const fw = getFw();
      out.show(true);
      out.appendLine('Windows serial and USB issues · ' + JSON.stringify(await drivers()));
      const boards = list((await run(['board', 'listall']))?.boards);
      const platforms = list((await run(['core', 'list']))?.platforms);
      if (!platforms.length) out.appendLine('No platforms installed. Open Board Manager → Search and install.');
      for (const p of platforms) {
        const fqbn = boards.find((b) => b.fqbn?.startsWith(p.id + ':'))?.fqbn;
        if (!fqbn) {
          out.appendLine('No available board for ' + p.id);
          continue;
        }
        const tools = (await fw.details({ fqbn })).tools_dependencies || [];
        out.appendLine(p.id + '@' + p.installed_version);
        for (const t of tools) {
          const present = fs.existsSync(
            path.join(home, 'data', 'packages', t.packager, 'tools', t.name, t.version),
          );
          out.appendLine((present ? 'Installed ' : 'Missing ') + t.name + ' ' + t.version);
        }
      }
    },
    boards: () => getManager().manage('core', w, execute),
    libraries: () => getManager().manage('lib', w, execute),
    board: async () => save(await getManager().selectBoard(w)),
    options: async () => save(await getManager().options(w, config())),
    sketch: selectSketch,
    create: () => selectSketch(true),
    reopen: () => w.showTextDocument(v.Uri.file(getFw().sketch(root(), config().sketch))),
    port: selectPort,
    verify: () => build(),
    upload: () => build(true),
    serial: () => ensureMonitor().open(),
    deps: async () => {
      const cfg = config();
      out.show(true);
      out.appendLine(
        'Last build · ' +
          (cfg.buildTime || 'none') +
          ' · ' +
          (cfg.buildBoard || '') +
          ' · ' +
          (cfg.buildSketch || ''),
      );
      out.appendLine(JSON.stringify(cfg.dependencies || [], null, 2));
    },
    output: () => out.show(),
  };
  async function execute(args) {
    out.show(true);
    out.appendLine(args.join(' '));
    await getArduino().run(args, false, (text) => out.append(text));
    out.appendLine('Done');
  }
  for (const [name, action] of Object.entries(actions)) {
    own(
      commands.registerCommand('crystal.embedded.' + name, async () => {
        try {
          root();
          if (name === 'output') return action();
          await exclusive(action);
        } catch (e) {
          fail(e);
        }
      }),
    );
  }
  const links = new Map(Object.entries({
    files: 'workbench.view.explorer', folder: 'workbench.action.files.openFolder',
    claude: 'crystal.workspace.claude', antigravity: 'crystal.workspace.antigravity',
    brain: 'crystal.brain.inspect', review: 'crystal.brain.buildRecord',
    memory: 'crystal.brain.memory', agents: 'crystal.brain.agents',
  }));
  function snapshot() {
    try {
      const c = config();
      return {
        sketch: c.sketch, board: c.board, port: c.port, count: devices.length,
        offline: !!c.port && !devices.some(d => d.port === c.port),
        options: Object.values(c.options || {}).join(', '), busy, status: serialMonitor ? serialMonitor.status() : 'Disconnected',
        result: last ? (last.success ? 'Passed' : 'Failed') : '',
      };
    } catch { return { unavailable: true }; }
  }
  const provider = w.registerWebviewViewProvider('crystal.embedded', {
    resolveWebviewView(view) {
      const web = view.webview;
      web.options = { enableScripts: true, localResourceRoots: [] };
      const refresh = () => { if (view.visible) void web.postMessage(snapshot()); };
      const show = async () => {
        visibility(view.visible);
        if (!view.visible) return;
        refresh();
        await commands.executeCommand('crystal.workspace.embedded');
        if (!view.visible || snapshot().unavailable) return;
        out.show(true);
        if (config().sketch) {
          try { await actions.reopen(); }
          catch { out.appendLine('Select an existing sketch or create a new one.'); }
        }
      };
      const handlers = [
        change.event(refresh),
        view.onDidChangeVisibility(() => show().catch(fail)),
        web.onDidReceiveMessage(id => {
          if (!view.visible || typeof id !== 'string') return;
          if (id === 'ready') return refresh();
          const command = Object.hasOwn(actions, id) ? 'crystal.embedded.' + id : links.get(id);
          if (command && (id === 'folder' || !snapshot().unavailable))
            return commands.executeCommand(command).then(undefined, fail);
        }),
      ];
      view.onDidDispose(() => {
        visibility(false);
        handlers.forEach(h => h.dispose());
      });
      web.html = (cachedArduinoHtml ??= fs.readFileSync(path.join(__dirname, 'arduino.html'), 'utf8'))
        .replaceAll('%n%', crypto.randomBytes(18).toString('hex'));
      void show().catch(fail);
    },
  });
  function visibility(shown) {
    clearInterval(watch);
    visible = shown;
    if (!visible) return;
    if (snapshot().unavailable) return;
    scan();
    watch = setInterval(scan, 10000);
  }
  own(
    out,
    problems,
    change,
    provider,
    ws.onDidChangeWorkspaceFolders(() => {
      serialMonitor?.disconnect();
      log?.clear();
      last = undefined;
      devices = [];
      problems.clear();
      serialMonitor?.closePanel();
      change.fire();
    }),
    {
      dispose() {
        disposed = true;
        clearInterval(watch);
        serialMonitor?.dispose();
      },
    },
  );

  return (...args) => {
    toolBridge ??= getEmbeddedTools().createBridge({
      fs,
      fw: getFw(),
      hash,
      secret,
      root,
      config,
      getLast: () => last,
      getSerialLines: () => ensureLog().lines,
      confirm,
      exclusive,
      build,
    });
    return toolBridge(...args);
  };
}
module.exports = { install, projectSettings };
