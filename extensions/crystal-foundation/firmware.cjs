'use strict';
const path = require('node:path'),
  fs = require('node:fs');
const { run, list } = require('./arduino.cjs');
const { secret } = require('./brain/scope.cjs');
const portPattern = /^COM[1-9]\d{0,3}$/;
function target(config) {
  const { fqbn, options = {} } = config;
  if (!/^[\w.-]+:[\w.-]+:[\w.-]+$/.test(fqbn || '')) throw Error('Select an installed board.');
  const opts = Object.entries(options).map(([key, value]) => {
    if (!/^[\w.-]+$/.test(key) || !/^[\w.+-]+$/.test(value)) throw Error('Invalid board option');
    return key + '=' + value;
  });
  return fqbn + (opts.length ? ':' + opts.join(',') : '');
}
function sketch(root, file) {
  if (!file || path.isAbsolute(file) || !file.endsWith('.ino')) throw Error('Choose a project sketch.');
  const full = path.resolve(root, file);
  if (
    !full.startsWith(root + path.sep) ||
    fs.realpathSync.native(full) !== full ||
    !fs.statSync(full).isFile() ||
    path.basename(full, '.ino') !== path.basename(path.dirname(full))
  )
    throw Error('Select the main .ino named after its containing folder.');
  return full;
}
async function devices() {
  return list((await run(['board', 'list']))?.detected_ports)
    .filter((p) => p.port?.protocol === 'serial' && portPattern.test(p.port.address))
    .map((p) => ({
      port: p.port.address,
      boards: list(p.matching_boards).map((b) => ({ name: b.name, fqbn: b.fqbn })),
    }));
}
async function libraries() {
  return list((await run(['lib', 'list']))?.installed_libraries).filter(row=>row.library?.name).map(({ library: l }) => ({
    name: l.name,
    version: l.version,
  }));
}
async function details(config, signal) {
  const board = target(config);
  const data = await run(['board', 'details', '-b', board], true, undefined, signal).catch(()=>null);
  if (data?.fqbn?.split(':').slice(0, 3).join(':') !== config.fqbn)
    throw Error('Board unavailable. Check Board Manager, then reselect your board and options.');
  return data;
}
function diagnostics(output) {
  return output
    .split(/\r?\n/)
    .flatMap((line) => {
      const match = line.match(/^(.+?):(\d+)(?::(\d+))?:\s*((?:fatal )?error|warning):\s*(.+)$/i);
      if (!match) return [];
      return [
        {
          file: path.basename(match[1]),
          line: +match[2],
          column: +match[3] || 1,
          severity: match[4],
          message: secret.test(line)
            ? '[excluded]'
            : match[5].replace(/[A-Za-z]:[\\/][^'"]+/g, '[path]').slice(0, 300),
        },
      ];
    })
    .slice(0, 50);
}
async function compile(root, config, log = () => {}, signal, output) {
  const file = sketch(root, config.sketch);
  const fqbn = target(config);
  let report = '';
  const append = (text) => {
    report = (report + text).slice(-65536);
    log(text);
  };
  let success = true,
    used = [];
  try {
    const result = await run(
      [
        'compile',
        '--jobs',
        '3',
        '--warnings',
        'default',
        ...(output ? ['--output-dir', output] : []),
        '-b',
        fqbn,
        file,
      ],
      true,
      append,
      signal,
    );
    success = result.success === true;
    append([result.compiler_out, result.compiler_err, result.error].filter(Boolean).join('\n'));
    used = list(result.builder_result?.used_libraries).map((l) => ({ name: l.name, version: l.version }));
  } catch (e) {
    if (signal?.aborted) throw e;
    success = false;
    if (!report) append(e.message);
  }
  return { success, fqbn, diagnostics: diagnostics(report), used, at: new Date().toISOString() };
}
module.exports = { target, sketch, devices, libraries, details, diagnostics, compile, portPattern };
