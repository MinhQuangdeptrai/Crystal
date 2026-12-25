'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const home = path.join(process.env.LOCALAPPDATA, 'Crystal', 'Arduino');
const managed = path.join(home, 'bin', 'arduino-cli.exe');
const config = path.join(home, 'config.yaml');
const esp = 'https://espressif.github.io/arduino-esp32/package_esp32_index.json';
const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const digest = 'c757f5143104fe1997ddd5c09b258c207352c9c556e4c0327963f921d00fece4';
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/^(ARDUINO_|PSModulePath$)/i.test(key)),
);
async function detect() {
  const bins = [
    managed,
    ...(process.env.PATH || '')
      .split(';')
      .filter((d) => path.isAbsolute(d))
      .map((d) => path.join(d, 'arduino-cli.exe')),
  ];
  for (const file of new Set(bins)) {
    if (!fs.existsSync(file) || hash(file) !== digest) continue;
    const { stdout } = await promisify(execFile)(file, ['version', '--format', 'json'], {
      windowsHide: true,
      env,
      cwd: home,
    });
    if (JSON.parse(stdout).VersionString === '1.6.1') return file;
  }
}
function setupScript() {
  const packaged = path.join(__dirname, 'm8-setup.ps1');
  return fs.existsSync(packaged) ? packaged : path.resolve(__dirname, '../../scripts/m8-setup.ps1');
}
async function setup() {
  fs.mkdirSync(home, { recursive: true });
  if (!(await detect())) {
    await promisify(execFile)(
      path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-File', setupScript()],
      { windowsHide: true, cwd: home, env },
    );
  }
  const bin = await detect();
  if (!bin) throw Error('Verified Arduino CLI unavailable');
  for (const dir of ['data', 'downloads', 'user', 'cache'])
    fs.mkdirSync(path.join(home, dir), { recursive: true });
  const settings = [
    'directories:',
    ...['data', 'downloads', 'user'].map((d) => '  ' + d + ': ' + JSON.stringify(path.join(home, d))),
    'board_manager:',
    '  additional_urls:',
    '    - ' + esp,
    'build_cache:',
    '  path: ' + JSON.stringify(path.join(home, 'cache')),
    'updater:',
    '  enable_notification: false',
    '',
  ].join('\n');
  if (!fs.existsSync(config)) fs.writeFileSync(config, settings, { flag: 'wx' });
  if (fs.readFileSync(config, 'utf8') !== settings) throw Error('Unexpected managed CLI configuration');
  return bin;
}
let ready, verifiedStamp;
function stamp(file) {
  try {
    const s = fs.statSync(file);
    return [s.size,s.mtimeMs,s.ctimeMs].join('/');
  } catch { return ''; }
}
async function run(args, json = true, log = () => {}, signal) {
  if (ready) {
    const pending = ready;
    const file = await pending;
    if (ready === pending && verifiedStamp !== stamp(file)+'|'+stamp(config)) ready = null;
  }
  const bin = await (ready ??= setup().then(file=>{
    verifiedStamp = stamp(file)+'|'+stamp(config);
    return file;
  }).catch((err) => {
    ready = null;
    throw Error('Arduino CLI unavailable. Check the network and use Tools → Setup / refresh indexes. ' +
      (err.message.includes('configuration') ? 'Existing configuration was preserved.' : ''));
  }));
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const argv = [...args, '--config-file', config, ...(json ? ['--json'] : [])];
    const launch = signal ? require('./jcode/job.cjs').owned(bin, argv) : [bin, argv];
    const child = spawn(...launch, {
      env,
      windowsHide: true,
      cwd: home,
      stdio: ['ignore', 'pipe', 'pipe'],
      signal,
    });
    let stdout = '',
      stderr = '',
      overflow = false;
    child.stdout.setEncoding('utf8').on('data', (text) => {
      if (!json) log(text);
      stdout += text;
      if (json && stdout.length > 48 * 1024 * 1024) {
        overflow = true;
        child.kill();
      }
      if (!json) stdout = stdout.slice(-32768);
    });
    child.stderr.setEncoding('utf8').on('data', (text) => {
      stderr = (stderr + text).slice(-32768);
      log(text);
    });
    child.once('error', (error) => {
      ready = null;
      reject(error);
    });
    child.once('close', (code) => {
      if (overflow) return reject(Error('CLI output exceeded limit. Narrow the search.'));
      if (code !== 0 && json && args[0] === 'compile') {
        try {
          const report = JSON.parse(stdout);
          if (report.success === false) return resolve(report);
        } catch {}
      }
      if (code !== 0) return reject(Error((stderr || stdout || 'Arduino CLI failed').slice(-8192)));
      try {
        resolve(json ? JSON.parse(stdout) : stdout);
      } catch {
        reject(Error('Invalid Arduino response'));
      }
    });
  });
}
async function drivers() {
  const ps = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
  const query =
    "Get-CimInstance Win32_PnPEntity -ErrorAction Stop | Where-Object { $_.PNPClass -eq 'Ports' -or ($_.PNPDeviceID -like 'USB*' -and $_.ConfigManagerErrorCode -ne 0) } | Select-Object Service,Status,ConfigManagerErrorCode | ConvertTo-Json -Compress";
  const { stdout } = await promisify(execFile)(ps, ['-NoProfile', '-NonInteractive', '-Command', query], {
    windowsHide: true,
    env,
    timeout: 20000,
  });
  return stdout.trim() ? [JSON.parse(stdout)].flat() : [];
}
// CLI 1.6.1 omits empty repeated fields, notably boards in listall.
function list(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw Error('Incomplete Arduino data. Use Tools → Setup / refresh indexes.');
  return value.filter(item => item && typeof item === 'object');
}
module.exports = { home, detect, setup, setupScript, run, esp, drivers, list };
