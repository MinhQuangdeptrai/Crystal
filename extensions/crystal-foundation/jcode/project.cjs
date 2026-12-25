'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { canonical, hash } = require('../brain/scope.cjs');

// Resolve the authorized folder from the host on every use. The UI must
// never supply this callback or select a different root in a chat message.
function captureProject(authorizedFolder) {
  const selected = authorizedFolder();
  if (!selected || !path.isAbsolute(selected)) return;
  const root = canonical(selected);
  const identity = fs.statSync(root, { bigint: true });
  if (!identity.isDirectory()) return;
  const { dev, ino } = identity;
  return {
    root,
    storageKey: hash(JSON.stringify([root, String(dev), String(ino)])),
    isCurrent() {
      try {
        const current = authorizedFolder();
        if (!current || !path.isAbsolute(current) || canonical(current) !== root) return false;
        const actual = fs.statSync(root, { bigint: true });
        return actual.isDirectory() && actual.dev === dev && actual.ino === ino;
      } catch {
        return false;
      }
    },
  };
}

module.exports = { captureProject };
