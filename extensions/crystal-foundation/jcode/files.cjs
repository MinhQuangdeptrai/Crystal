'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const scope = require('../brain/scope.cjs');
const { absent, content, directory, limit } = require('../snapshot-store.cjs');
class FileProblem extends Error {}
function requireThat(value, message = 'Excluded, outside the workspace, dirty or unsafe file.') {
  if (!value) throw new FileProblem(message);
}
const str = (maxLength) => ({ type: 'string', maxLength, minLength: 1 }),
  filename = str(500);
const schema = (properties, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});
const offset = { type: 'integer', minimum: 0, maximum: 4194304 };
function registerFiles(
  register,
  { root, storage, dirty, exclude, approve, checkpoint, changed = () => {}, key },
) {
  const seen = new Map();
  function guard(file, folder = false) {
    requireThat(scope.allowed(file, exclude()) && (folder || scope.sourcePath(file)));
    requireThat(!/[<>?"*|\u202a-\u202e\u2066-\u2069]/.test(file));
    for (const part of file.split('/'))
      requireThat(
        !/^(?:\.|con(?:in\$|out\$)?(?:\.|$)|aux(?:\.|$)|nul(?:\.|$)|prn(?:\.|$)|(?:lpt|com)[0-9¹²³](?:\.|$))/i.test(
          part,
        ),
      );
    const full = path.join(root, file);
    requireThat(scope.canonical(root) === root && !dirty(full));
    let parent = root;
    for (const piece of file.split('/').slice(0, -1)) {
      parent = path.join(parent, piece);
      requireThat(
        fs.existsSync(parent) && !fs.lstatSync(parent).isSymbolicLink() && scope.canonical(parent) === parent,
        'Parent directory missing or unsafe. Use create_directory for each parent.',
      );
    }
    return full;
  }
  const files = async () => scope.inventoryAsync(root, await scope.identityAsync(root), exclude(), storage);
  async function read(file, list) {
    list ||= await files();
    guard(file);
    requireThat(list.has(file));
    const record = content(root, file, exclude());
    requireThat(record && !record.text.includes(key));
    return record;
  }
  async function fresh(file, folder = false) {
    guard(file, folder);
    const id = await scope.identityAsync(root);
    await files();
    requireThat(
      absent(root, file) && !(await scope.ignoredPathAsync(root, id, file + (folder ? '/' : ''), storage)),
      'Target exists or is ignored.',
    );
  }
  async function commit(action, detail, rows, live, prior) {
    for (const row of rows) {
      requireThat(
        !seen.has(row.file) || seen.get(row.file) === prior?.stamp,
        'File changed since last read. Read again.',
      );
    }
    for (const { file, current } of rows) {
      guard(file, current === directory);
      if (typeof current === 'string' && current !== directory)
        requireThat(
          !scope.secret.test(current) &&
            !current.includes(key) &&
            !/[\0\ufffd]/.test(current) &&
            Buffer.byteLength(current) <= limit,
        );
    }
    requireThat((await approve(action, detail)) && live(), 'Action denied or cancelled.');
    const check = () => {
      if (!live()) return false;
      for (const r of rows) guard(r.file, r.current === directory);
      return !prior || content(root, rows[0].file, exclude())?.stamp === prior.stamp;
    };
    requireThat(check(), 'File changed since inspection. Read again.');
    requireThat(typeof checkpoint.commit === 'function', 'Enable M9 snapshots before editing.');
    const batch = await checkpoint.commit(rows, check);
    for (const row of rows) seen.delete(row.file);
    for (const r of rows)
      changed({
        file: r.file,
        batch,
        kind: r.current === null ? 'Deleted' : r.old === null ? 'Added' : 'Modified',
      });
    return 'Saved ' + rows.map((r) => r.file).join(', ');
  }
  register(
    'workspace_files',
    'List a project tree of eligible source files. Optional case-insensitive filename substring and page offset.',
    schema({ query: str(200), offset }, []),
    async ({ query = '', offset = 0 }, live) => {
      requireThat((await approve('Share project file names', root)) && live());
      const entries = [...(await files())]
        .filter((f) => {
          try {
            guard(f);
            return (
              f.toLowerCase().includes(query.toLowerCase()) && !!scope.safeFile(root, f, exclude(), limit)
            );
          } catch {
            return false;
          }
        })
        .sort();
      return { total: entries.length, files: entries.slice(offset, offset + 100) };
    },
  );
  register(
    'search_files',
    'Search eligible project files for literal text. Returns up to 60 matching lines per bounded scan. Pass nextFile as offset to continue.',
    schema({ query: str(256), offset }, ['query']),
    async ({ query, offset = 0 }, live) => {
      requireThat((await approve('Search saved files', query)) && live());
      const list = await files(),
        names = [...list].sort(),
        matches = [];
      let i = offset,
        bytes = 0;
      for (; i < names.length && i < offset + 300 && bytes < 8 * 1024 * 1024 && matches.length < 60; i++) {
        const file = names[i];
        let text;
        if (i % 20 === 0) await new Promise((resolve) => setImmediate(resolve));
        requireThat(live());
        try {
          text = (await read(file, list)).text;
        } catch {
          continue;
        }
        bytes += Buffer.byteLength(text);
        let at = 0,
          line = 1;
        while (at < text.length && matches.length < 60) {
          const end = text.indexOf('\n', at),
            row = text.slice(at, end < 0 ? undefined : end);
          const hit = row.indexOf(query);
          if (hit >= 0) matches.push({ file, line, text: row.slice(Math.max(0, hit - 80), hit + 200) });
          if (end < 0) break;
          at = end + 1;
          line++;
        }
      }
      return { matches, nextFile: i < names.length ? i : null, truncated: matches.length === 60 };
    },
  );
  register(
    'read_file',
    'Read saved UTF-8 text. Use forward slashes and optional character offset and length (up to 32000).',
    schema({ path: filename, offset, length: { type: 'integer', minimum: 1, maximum: 32000 } }, ['path']),
    async ({ path: file, offset = 0, length = 32000 }, live) => {
      const record = await read(file);
      requireThat((await approve('Read file', file)) && live());
      requireThat(
        (await read(file)).stamp === record.stamp &&
          Number.isInteger(offset) &&
          offset >= 0 &&
          Number.isInteger(length) &&
          length > 0 &&
          length <= 32000,
      );
      seen.set(file, record.stamp);
      const text = record.text;
      const slice = text.slice(offset, offset + length);
      return text.length === slice.length && slice
        ? slice
        : {
            text: slice,
            total: text.length,
            nextOffset: offset + length < text.length ? offset + length : null,
          };
    },
  );
  register(
    'create_directory',
    'Create one new directory inside an existing project directory. Use relative paths.',
    schema({ path: filename }),
    async ({ path: file }, live) => {
      await fresh(file, true);
      return commit('Create directory', file, [{ file, old: null, current: directory }], live);
    },
  );
  const full = schema({ path: filename, text: { type: 'string', maxLength: 64000 } });
  register(
    'create_file',
    'Create a new source, README or test file in an existing directory. Never overwrites.',
    full,
    async ({ path: file, text }, live) => {
      requireThat(typeof text === 'string' && text.length <= 64000);
      await fresh(file);
      return commit('Create file', file + '\n\n' + text, [{ file, old: null, current: text }], live);
    },
  );
  register(
    'write_file',
    'Replace the full text of an existing file up to 64000 characters. Use edit_file for large files.',
    full,
    async ({ path: file, text }, live) => {
      const r = await read(file);
      requireThat(
        typeof text === 'string' && text.length <= 64000 && r.text !== text && r.text.length <= 64000,
        'Unchanged or too large. Use edit_file.',
      );
      return commit('Replace file', file + '\n\n' + text, [{ file, old: r.text, current: text }], live, r);
    },
  );
  register(
    'edit_file',
    'Apply one or more ordered exact, unique multi-line replacements atomically. Match oldText including whitespace.',
    schema({
      path: filename,
      edits: {
        type: 'array',
        minItems: 1,
        maxItems: 24,
        items: schema({ oldText: str(16000), newText: { type: 'string', maxLength: 32000 } }),
      },
    }),
    async ({ path: file, edits }, live) => {
      const r = await read(file);
      let text = r.text;
      requireThat(
        Array.isArray(edits) &&
          edits.length <= 24 &&
          edits.every((e) => typeof e.oldText === 'string' && typeof e.newText === 'string') &&
          JSON.stringify(edits).length <= 64000,
        'Edit request too large.',
      );
      for (const edit of edits) {
        const at = text.indexOf(edit.oldText);
        requireThat(
          edit.oldText && at >= 0 && text.lastIndexOf(edit.oldText) === at,
          'Expected exactly one match. Read current text first.',
        );
        text = text.slice(0, at) + edit.newText + text.slice(at + edit.oldText.length);
      }
      requireThat(text !== r.text, 'No changes.');
      return commit(
        'Edit file',
        file + '\n\n' + edits.map((e) => '- ' + e.oldText + '\n+ ' + e.newText).join('\n'),
        [{ file, old: r.text, current: text }],
        live,
        r,
      );
    },
  );
  register(
    'move_file',
    'Move or rename one eligible file to an absent destination.',
    schema({ path: filename, destination: filename }),
    async ({ path: file, destination }, live) => {
      const r = await read(file);
      await fresh(destination);
      return commit(
        'Move file',
        file + ' → ' + destination,
        [
          { file, old: r.text, current: null },
          { file: destination, old: null, current: r.text },
        ],
        live,
        r,
      );
    },
  );
  register(
    'delete_file',
    'Delete one eligible file only after explicit approval.',
    schema({ path: filename }),
    async ({ path: file }, live) => {
      const r = await read(file);
      return commit('Delete file', file, [{ file, old: r.text, current: null }], live, r);
    },
  );
}
module.exports = { registerFiles, FileProblem };
