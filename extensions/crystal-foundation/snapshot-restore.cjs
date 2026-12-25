'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const scope = require('./brain/scope.cjs');
const { content, absent, directory } = require('./snapshot-store.cjs');

// Only restore the exact postimage. Never traverse a link or replace a dirty buffer.
function restore(root, rows, dirty, exclude = []) {
  if (rows.length === 1 && [rows[0].old, rows[0].current].includes(directory)) {
    const { file, old, current } = rows[0],
      full = path.join(root, file);
    if (
      !scope.allowed(file, exclude) ||
      dirty(full) ||
      scope.canonical(path.dirname(full)) !== path.dirname(full)
    )
      throw Error('Conflict');
    if (old === directory && current === null && absent(root, file)) return fs.mkdirSync(full);
    if (
      current === directory &&
      old === null &&
      fs.lstatSync(full).isDirectory() &&
      scope.canonical(full) === full
    )
      return fs.rmdirSync(full);
    throw Error('Conflict');
  }
  const paths = new Set();
  const plan = rows.map(({ file, old, current }) => {
    if (!scope.allowed(file, exclude) || paths.has(file.toLowerCase())) throw Error('Invalid path');
    paths.add(file.toLowerCase());
    const full = path.join(root, file);
    if (dirty(full) || scope.canonical(path.dirname(full)) !== path.dirname(full)) throw Error('Conflict');
    if (current === null ? !absent(root, file) : content(root, file, exclude)?.text !== current)
      throw Error('Conflict');
    return { full, old, current };
  });
  const touched = [];
  try {
    for (const p of plan) {
      touched.push(p);
      if (p.current !== null) {
        const backup = path.join(path.dirname(p.full), '.crystal-' + randomUUID() + '.bak');
        fs.renameSync(p.full, backup);
        p.backup = backup;
        if (!fs.lstatSync(backup).isFile() || !fs.readFileSync(backup).equals(Buffer.from(p.current)))
          throw Error('Concurrent write');
      }
      if (p.old !== null) {
        const mode = p.backup ? fs.statSync(p.backup).mode : 0o600;
        fs.writeFileSync(p.full, p.old, { flag: 'wx', mode });
        p.written = true;
      }
    }
  } catch (e) {
    for (const p of touched.reverse()) {
      try {
        if (p.written && fs.readFileSync(p.full).equals(Buffer.from(p.old))) fs.unlinkSync(p.full);
        if (p.backup) {
          fs.copyFileSync(p.backup, p.full, fs.constants.COPYFILE_EXCL);
          fs.unlinkSync(p.backup);
        }
      } catch {
        /* Preserve the adjacent .bak if another process wrote the destination. */
      }
    }
    throw Error('Interrupted');
  }
  for (const p of touched) if (p.backup) fs.unlinkSync(p.backup);
}
module.exports = { restore };
