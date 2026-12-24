'use strict';
const { spawn } = require('node:child_process'),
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
function connect(port, baud, receive, notify) {
  if (!portPattern.test(port) || !Number.isInteger(baud) || baud < 300 || baud > 2000000)
    throw Error('Invalid serial settings');
  const child = spawn(
    path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    [
      '-NoProfile',
      '-NonInteractive',
      '-File',
      path.join(__dirname, 'serial.ps1'),
      '-Port',
      port,
      '-Baud',
      String(baud),
    ],
    {
      windowsHide: true,
      env: Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^psmodulepath$/i.test(key))),
    },
  );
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
module.exports = { BufferLog, values, connect };
