'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { createHash } = require('node:crypto');
const digest = '1a167f29f1dc56c879e4c6f43c06f0b254cd08c09f9fc44c296eb627f8142a8f';
function launcher() {
  let file = path.join(__dirname, 'job.exe');
  if (!fs.existsSync(file) && !fs.existsSync(path.join(__dirname, 'runtime')))
    file = path.resolve(__dirname, '../../../.crystal-local/m11/job.exe');
  if (
    !fs.lstatSync(file).isFile() ||
    createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== digest
  )
    throw Error('Integrity');
  return file;
}
function owned(exe, args) {
  if (!path.isAbsolute(exe)) throw Error('Invalid executable');
  return [launcher(), [String(process.pid), exe, ...args]];
}
module.exports = { launcher, owned, digest };
