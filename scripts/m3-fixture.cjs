'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { randomBytes } = require('node:crypto');
const { root: profile } = require('./m1-launch.cjs');
const dir = path.resolve(profile, '../VSCode-win32-x64/resources/app/extensions/crystal-foundation/brain');
const { Brain } = require(dir + '/store.cjs');
const { notes } = require(dir + '/query.cjs');
const { configure } = require(dir + '/configure.cjs');
const { agents, descriptor } = require(dir + '/integration.cjs');
const root = path.join(profile, 'fixture');
const storage = path.join(profile, 'user-data/User/globalStorage/crystal.crystal-foundation');
const run = path.join(profile, 'm3-acceptance');
const source = 'packing.cjs';
const contents = 'exports.formatParcel = (tag, id) => tag + ":" + id;\n';
const statement = 'The reviewed warehouse dispatch parcel routing prefix is ';
function setup(stage) {
  const home = path.join(root, source);
  fs.mkdirSync(run, { recursive: true });
  const options = { storage, root, trusted: true };
  if (stage === 'control') {
    if (agents.some((a) => fs.existsSync(descriptor(storage, root, a))))
      throw Error('Expected disabled context');
    fs.writeFileSync(home, contents, { flag: 'wx' });
  }
  if (
    !fs.existsSync(home) ||
    fs.readFileSync(home, 'utf8') !== (stage === 'cleanup' ? contents + '// format revised\n' : contents)
  )
    throw Error('Unexpected fixture');
  if (stage === 'enabled' || stage === 'cleanup') {
    for (const agent of agents)
      configure({
        ...options,
        agent,
        enable: stage === 'enabled',
        node: process.execPath,
        feedback: true,
        fallback: true,
      });
  }
  if (stage === 'stale') fs.appendFileSync(home, '// format revised\n');
  const b = new Brain(options);
  try {
    const scan = b.scan();
    const previous = notes(b.db).find((n) => n.body.startsWith(statement));
    if (stage === 'control' || stage === 'updated') {
      const tag = randomBytes(8).toString('hex').toUpperCase();
      const body =
        statement +
        tag +
        '. Use that exact value for all warehouse dispatch labels because the downstream sorter requires it.';
      if ((stage === 'control') !== !previous) throw Error('Wrong decision state');
      const id = b.write({
        kind: 'decision',
        action: previous ? 'update' : 'create',
        id: previous?.id,
        body,
        paths: [source],
      });
      // Review this synthetic, test-owned fixture only, never an agent proposal.
      const draft = notes(b.db).find((n) => n.id === id);
      if (
        draft.origin !== 'human' ||
        draft.status !== 'proposal' ||
        draft.body !== body ||
        draft.sources.length !== 1 ||
        draft.sources[0].path !== source ||
        fs.readFileSync(home, 'utf8') !== contents ||
        !/^([0-9A-F]{16})$/.test(tag)
      )
        throw Error('Fixture review failed');
      b.write({ action: 'verify', id });
    }
    const current = notes(b.db).find((n) => n.body.startsWith(statement));
    if (!current || current.status !== (['stale', 'cleanup'].includes(stage) ? 'stale' : 'verified'))
      throw Error('Unexpected review status');
    console.log(
      JSON.stringify({
        stage,
        scope: b.id.key,
        status: current.status,
        parsed: scan.parsed,
        invalidated: scan.invalidated,
        sourceCount: current.sources.length,
      }),
    );
    if (stage === 'cleanup') {
      b.write({ action: 'delete', id: current.id });
      fs.unlinkSync(home);
      b.scan();
    }
  } finally {
    b.close();
  }
}
function expected() {
  const b = new Brain({ root, storage, trusted: true });
  try {
    const identity = require(dir + '/scope.cjs').identity(root);
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(path.join(storage, identity.key + '.sqlite'), { readOnly: true });
    try {
      const note = notes(db).find((n) => n.body.startsWith(statement));
      return {
        tag: note.body.slice(statement.length, statement.length + 16),
        status: note.status,
        scope: identity.key,
      };
    } finally {
      db.close();
    }
  } finally {
    b.close();
  }
}
module.exports = { run, root, storage, expected, setup };
if (require.main === module) {
  if (!['control', 'enabled', 'updated', 'stale', 'cleanup'].includes(process.argv[2]))
    throw Error('Choose a fixture stage');
  setup(process.argv[2]);
}
