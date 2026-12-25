'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { run, setup, home, drivers, list } = require('./arduino.cjs');
const fw = require('./firmware.cjs'),
  manager = require('./embedded-manager.cjs'),
  serial = require('./serial.cjs');
const { canonical, secret, hash } = require('./brain/scope.cjs');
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
  const log = new serial.BufferLog();
  let panel,
    connection,
    status = 'Disconnected',
    pending,
    busy = false,
    last,
    devices = [],
    watch,
    scanning = false,
    plotStart = '',
    visible = false,
    disposed = false;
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
    display();
  };
  function display() {
    if (!panel || pending) return;
    pending = setTimeout(() => {
      pending = null;
      if (!panel) return;
      try {
        const { baud, port } = config();
        const rows = log.lines;
        panel.webview.postMessage({
          baud,
          port,
          status,
          rows: rows.slice(-500),
          skipped: log.skipped + Math.max(0, rows.length - 500),
          plot: rows
            .filter((r) => r.at > plotStart && Object.keys(r.data).length)
            .map((r) => ({ at: r.at, data: r.data })),
          connected: !!connection,
        });
      } catch {}
    }, 200);
  }
  const disconnect = () => {
    connection?.close();
    connection = undefined;
    status = 'Disconnected';
    display();
    change.fire();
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
      if (
        !fs.existsSync(path.join(home, 'data', 'package_index.json')) ||
        !fs.existsSync(path.join(home, 'data', 'package_esp32_index.json'))
      ) {
        await exclusive(actions.setup);
      }
      const found = await fw.devices();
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
    if (connection) throw Error('Disconnect the monitor before changing ports.');
    devices = await fw.devices();
    if (!devices.length) return void w.showInformationMessage('No serial devices. Connect a USB board to upload. Verify works without a port.');
    const pick = await w.showQuickPick(
      devices.map((d) => ({
        label: d.port,
        description: d.boards.map((b) => b.name).join(', ') || 'No board identified',
      })),
      { title: 'Serial port · verify physical device' },
    );
    if (pick) {
      log.clear();
      await save({ port: pick.label });
    }
  }
  async function checkPort(port) {
    if (!port || !(await fw.devices()).some((d) => d.port === port))
      throw Error('Select a currently connected serial port.');
  }
  async function selectSketch(create = false) {
    const folder = root();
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
    if (upload && connection) throw Error('Disconnect Serial Monitor before uploading.');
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
        if (root() !== folder || connection || config().port !== cfg.port)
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
  async function onSerial(m) {
    const folder = root(),
      cfg = config();
    if (m.action === 'disconnect') return disconnect();
    if (m.action === 'port') return exclusive(selectPort);
    if (m.action === 'connect')
      return exclusive(async () => {
        if (connection) return;
        await checkPort(cfg.port);
        if (
          !(await confirm(
            'Open ' + cfg.port + ' at ' + m.baud + ' baud?',
            'Opening a serial port may reset hardware. Confirm the target first.',
            'Connect',
          ))
        )
          return;
        if (root() !== folder || !Number.isInteger(m.baud) || m.baud < 300 || m.baud > 2000000)
          throw Error('Invalid serial settings.');
        await save({ baud: m.baud });
        log.clear();
        status = 'Connecting';
        connection = serial.connect(
          cfg.port,
          m.baud,
          (chunk) => {
            log.push(chunk);
            display();
          },
          (s) => {
            status = s;
            if (s !== 'Connected') connection = undefined;
            display();
            change.fire();
          },
        );
        display();
      });
    if (m.action === 'send') {
      const port = connection;
      if (!port || typeof m.text !== 'string' || /[\x00-\x1f]/.test(m.text))
        throw Error('Invalid serial request');
      if (
        (await confirm(
          'Send this command to ' + cfg.port + '?',
          JSON.stringify(m.text) + ' + LF\nThis can actuate hardware.',
          'Send once',
        )) &&
        port === connection &&
        root() === folder
      )
        port.send(m.text);
      return;
    }
    if (m.action === 'clear') log.clear();
    if (m.action === 'reset') plotStart = new Date().toISOString();
    if (['csv', 'save'].includes(m.action)) {
      let text = log.lines.map((r) => r.at + ' ' + r.text).join('\n');
      const csv = m.action === 'csv';
      if (csv) {
        const rows = log.lines
          .filter((r) => r.at > plotStart && r.at <= m.end && Object.keys(r.data).length)
          .slice(-Math.min(2000, Math.max(1, m.points)));
        if (!rows.length) throw Error('No retained numeric data to export.');
        const keys = [...new Set(rows.flatMap((r) => Object.keys(r.data)))].slice(0, 8);
        text = [['UTC', ...keys], ...rows.map((r) => [r.at, ...keys.map((k) => r.data[k])])]
          .map((row) => row.join(','))
          .join('\n');
      }
      const dest = await w.showSaveDialog({ filters: csv ? { CSV: ['csv'] } : { Log: ['log'] } });
      if (dest) await ws.fs.writeFile(dest, Buffer.from(text));
    }
    display();
  }
  async function monitor() {
    if (panel) return panel.reveal();
    panel = w.createWebviewPanel('crystal.serial', 'Serial Monitor & Plotter', v.ViewColumn.Beside, {
      enableScripts: true,
      localResourceRoots: [],
      retainContextWhenHidden: true,
    });
    panel.onDidDispose(() => {
      panel = undefined;
      disconnect();
    });
    panel.webview.onDidReceiveMessage((m) => onSerial(m).catch(fail));
    panel.webview.html = fs
      .readFileSync(path.join(__dirname, 'serial.html'), 'utf8')
      .replaceAll('%n%', crypto.randomBytes(18).toString('hex'));
  }
  const actions = {
    setup: async () => {
      await setup();
      for (const k of ['core', 'lib']) await execute([k, 'update-index']);
      if (visible) visibility(true);
    },
    drivers: async () => {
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
    boards: () => manager.manage('core', w, execute),
    libraries: () => manager.manage('lib', w, execute),
    board: async () => save(await manager.selectBoard(w)),
    options: async () => save(await manager.options(w, config())),
    sketch: selectSketch,
    create: () => selectSketch(true),
    reopen: () => w.showTextDocument(v.Uri.file(fw.sketch(root(), config().sketch))),
    port: selectPort,
    verify: () => build(),
    upload: () => build(true),
    serial: monitor,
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
    await run(args, false, (text) => out.append(text));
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
        options: Object.values(c.options || {}).join(', '), busy, status,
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
      web.html = fs.readFileSync(path.join(__dirname, 'arduino.html'), 'utf8')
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
      disconnect();
      log.clear();
      last = undefined;
      devices = [];
      problems.clear();
      panel?.dispose();
      change.fire();
    }),
    {
      dispose() {
        disposed = true;
        clearInterval(watch);
        clearTimeout(pending);
        connection?.close();
        panel?.dispose();
      },
    },
  );

  return async (folder, agent, name, args, valid, signal, denied) => {
    if (folder !== root() || !valid()) throw Error();
    const c = config();
    if(name==='build_record'){
      if(!last || last.sketch!==c.sketch || hash(await fs.promises.readFile(fw.sketch(folder,c.sketch)))!==last.source)
        throw Error('Verify the current sketch first.');
      return {path:c.sketch.replaceAll('\\','/'),body:[
        'Firmware build '+last.at+' · '+last.fqbn+' · '+(last.success?'compiled':'failed'),
        'Libraries: '+last.used.map(l=>l.name+'@'+l.version).join(', '),
        ...last.diagnostics.slice(0,4).map(d=>d.file+':'+d.line+' '+d.message)
      ].join('\n').slice(0,1800)};
    }
    if (name === 'discover_boards') return fw.devices();
    if (name === 'installed_libraries') return (await fw.libraries()).slice(0, 300);
    if (name === 'firmware_configuration') return c;
    if (name === 'compiler_diagnostics') return last || { status: 'No build in this window' };
    if (name === 'shared_serial') {
      const text = log.lines
        .slice(-20)
        .map((r) => r.text)
        .join('\n')
        .slice(-2000);
      if (
        !text ||
        secret.test(text) ||
        !(await confirm('Share these lines with ' + agent + '?', text, 'Share once')) ||
        !valid()
      ) { denied?.(); throw Error(); }
      return { untrustedSerial: text };
    }
    fw.sketch(folder, c.sketch);
    if (
      name === 'compile_firmware' &&
      (await confirm(
        'Compile for ' + agent + '?',
        c.sketch + ' · ' + fw.target(c) + '\nUses installed compilers. No upload.',
        'Compile',
      )) &&
      valid() &&
      c.sketch === config().sketch &&
      fw.target(c) === fw.target(config())
    )
      return exclusive(() => build(false, valid, signal));
    if (name === 'compile_firmware' || name === 'shared_serial') denied?.();
    if (
      name === 'propose_firmware_fix' &&
      (await confirm('Save unverified proposal from ' + agent + '?', args.proposal, 'Save proposal')) &&
      valid()
    )
      return { path: c.sketch.replaceAll('\\', '/') };
    throw Error('Denied');
  };
}
module.exports = { install, projectSettings };
