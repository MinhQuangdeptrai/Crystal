'use strict';
const { spawn } = require('node:child_process'),
  crypto = require('node:crypto'),
  fs = require('node:fs'),
  path = require('node:path');
const { portPattern } = require('./firmware.cjs');
function values(line) {
  const data = Object.create(null);
  let i = 0;
  for (const word of line
    .trim()
    .split(/[\s,;]+/)
    .slice(0, 16)) {
    const m = /^(?:([a-zA-Z][\w.-]{0,24})[:=])?([-+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)$/i.exec(word);
    if (m && Number.isFinite(+m[2])) data[m[1] || 'ch' + ++i] = +m[2];
  }
  return data;
}
class BufferLog {
  constructor() {
    this.clear();
  }
  clear() {
    this.lines = [];
    this.partial = '';
    this.skipped = 0;
  }
  push(chunk) {
    const rows = (this.partial + chunk).split(/\r\n|\r|\n/);
    this.partial = rows.pop().slice(-1024);
    if (rows.length > 2000) this.skipped += rows.length - 2000;
    for (const row of rows.slice(-2000)) {
      const text = row.slice(0, 1024);
      this.lines.push({ text, at: new Date().toISOString(), data: values(text) });
    }
    if (this.lines.length > 2000) {
      this.skipped += this.lines.length - 2000;
      this.lines = this.lines.slice(-2000);
    }
  }
}
let cachedSerialHtml;
function connect(port, baud, receive, notify) {
  if (!portPattern.test(port) || !Number.isInteger(baud) || baud < 300 || baud > 2000000)
    throw Error('Invalid serial settings');
  const ps = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
  const psArgs = [
    '-NoProfile',
    '-NonInteractive',
    '-File',
    path.join(__dirname, 'serial.ps1'),
    '-Port',
    port,
    '-Baud',
    String(baud),
  ];
  let launch = [ps, psArgs];
  try {
    launch = require('./jcode/job.cjs').owned(ps, psArgs);
  } catch {
    // Fallback when running from source without compiled job.exe.
  }
  const child = spawn(...launch, {
    windowsHide: true,
    env: Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^psmodulepath$/i.test(key))),
  });
  let ready = false,
    closed = false;
  child.stderr.setEncoding('utf8').on('data', (s) => {
    if (!closed && s.includes('READY')) {
      ready = true;
      notify('Connected');
    }
  });
  child.stdout.setEncoding('utf8').on('data', (s) => {
    if (!closed) receive(s);
  });
  const fail = () => {
    if (closed) return;
    closed = true;
    child.kill();
    notify('Port unavailable or disconnected. Check driver and other monitors.');
  };
  child.once('error', fail);
  child.once('close', fail);
  child.stdin.on('error', fail);
  return {
    send(text) {
      if (
        !ready ||
        closed ||
        typeof text !== 'string' ||
        Buffer.byteLength(text) > 1024 ||
        /[\x00-\x1f]/.test(text)
      )
        throw Error('Not connected or invalid command');
      child.stdin.write(Buffer.from(text + '\n').toString('base64') + '\n');
    },
    close() {
      closed = true;
      child.stdin.end();
      child.kill();
    },
  };
}
function createMonitor({ vscode, dirname, root, config, save, log, confirm, selectPort, checkPort, exclusive, onChange, fail }) {
  const { window: w, workspace: ws } = vscode;
  let panel,
    connection,
    status = 'Disconnected',
    pending,
    plotStart = '';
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
    onChange();
  };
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
        connection = connect(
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
            onChange();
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
  async function open() {
    if (panel) return panel.reveal();
    panel = w.createWebviewPanel('crystal.serial', 'Serial Monitor & Plotter', vscode.ViewColumn.Beside, {
      enableScripts: true,
      localResourceRoots: [],
      retainContextWhenHidden: true,
    });
    panel.onDidDispose(() => {
      panel = undefined;
      disconnect();
    });
    panel.webview.onDidReceiveMessage((m) => onSerial(m).catch(fail));
    panel.webview.html = (cachedSerialHtml ??= fs.readFileSync(path.join(dirname, 'serial.html'), 'utf8'))
      .replaceAll('%n%', crypto.randomBytes(18).toString('hex'));
  }
  return {
    status: () => status,
    connected: () => !!connection,
    display,
    disconnect,
    open,
    closePanel: () => panel?.dispose(),
    dispose() {
      clearTimeout(pending);
      connection?.close();
      panel?.dispose();
    },
  };
}
module.exports = { BufferLog, values, connect, createMonitor };
