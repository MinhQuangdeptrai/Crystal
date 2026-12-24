'use strict';
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const scope = require('../brain/scope.cjs');
const mcp = require('../brain/mcp.cjs');
const firmware = require('../embedded-tools.cjs');
const browser = require('../browser-tools.cjs');
const { content } = require('../snapshot-store.cjs');
const { restore } = require('../snapshot-restore.cjs');

function hostTools({ root, storage, valid, approve, dirty, exclude, checkpoint, brain, embedded, web, key }) {
  const tools = [];
  function register(name, description, parameters, invoke) {
    tools.push({
      name,
      description,
      parameters,
      async execute(args, { signal }) {
        const live = () => valid() && !signal.aborted;
        const safe = (t) => !scope.secret.test(t) && !t.includes(key);
        try {
          if (!live() || !safe(JSON.stringify(args))) throw Error();
          const data = await invoke(args, live, signal);
          const output = typeof data === 'string' ? data : JSON.stringify(data);
          if (!live() || !output || !safe(output) || output.length > 65536) throw Error();
          return output;
        } catch {
          return { output: '', error: 'Denied, unavailable or unsafe result. Stop and consult the user.' };
        }
      },
    });
  }
  function fields(properties) {
    return {
      type: 'object',
      required: Object.keys(properties),
      additionalProperties: false,
      properties: Object.fromEntries(
        Object.entries(properties).map(([k, max]) => [k, { type: 'string', minLength: 1, maxLength: max }]),
      ),
    };
  }
  const files = () => scope.inventory(root, scope.identity(root), exclude(), storage);
  register('workspace_files', 'List project source files by relative path.', fields({}), async (_, live) => {
    if (!(await approve('Share project file names', root)) || !live()) throw Error();
    return [...files()].slice(0, 500);
  });
  register(
    'read_file',
    'Read a saved project text file by relative path with forward slashes.',
    fields({ path: 500 }),
    async ({ path: file }, live) => {
      if (
        !files().has(file) ||
        dirty(path.join(root, file)) ||
        !(await approve('Read file', file)) ||
        !live()
      )
        throw Error();
      return content(root, file, exclude())?.text;
    },
  );
  register(
    'write_file',
    'Replace the full text of an existing source file after approval. Read it first.',
    fields({ path: 500, text: 16000 }),
    async ({ path: file, text }, live) => {
      const current = content(root, file, exclude())?.text;
      if (!files().has(file) || current === undefined || /[\0\ufffd]/.test(text) || text === current)
        throw Error();
      if (!(await approve('Replace file', file + '\n\n' + text)) || !live()) throw Error();
      await checkpoint();
      if (!live() || !files().has(file)) throw Error();
      restore(root, [{ file, old: text, current }], dirty, exclude());
      await checkpoint();
      return 'Saved ' + file;
    },
  );
  register(
    'powershell',
    'Run a single approved PowerShell command in the workspace. Never open a browser or request credentials.',
    fields({ command: 1000 }),
    async ({ command }, live, signal) => {
      if (
        /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(command) ||
        !(await approve(
          'Run PowerShell with your Windows account',
          root +
            '\n\n' +
            command +
            '\n\nThis can access files outside the project. Output goes to the provider.',
        )) ||
        !live()
      )
        throw Error();
      await checkpoint();
      if (!live()) throw Error();
      const env = {};
      for (const k of [
        'SystemRoot',
        'WINDIR',
        'ComSpec',
        'TEMP',
        'TMP',
        'PATH',
        'PATHEXT',
        'USERPROFILE',
        'LOCALAPPDATA',
        'APPDATA',
      ])
        if (process.env[k]) env[k] = process.env[k];
      const shell = path.join(env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
      const { stdout, stderr } = await promisify(execFile)(
        shell,
        ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command],
        { cwd: root, signal, env, windowsHide: true, timeout: 25000, maxBuffer: 32768 },
      );
      return stdout + stderr || 'Exit 0';
    },
  );

  // Use Crystal's actual MCP dispatch, schemas and validators in process. No server imports.
  function connect(contract, run) {
    for (const t of contract.list)
      register(t.name, t.description, t.inputSchema, async (args, live) => {
        const dispatch = mcp.session((name, input) => run(name, input, live), contract);
        await dispatch({ jsonrpc: '2.0', id: 1, method: 'initialize' });
        const { result } = await dispatch({
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: { name: t.name, arguments: args },
        });
        if (!result || result.isError) throw Error();
        return result.content[0].text;
      });
  }
  connect({ list: mcp.list, validate: require('../brain/query.cjs').validate }, async (name, args, live) => {
    if (!(await approve('Share Brain context', name + '\n' + JSON.stringify(args))) || !live()) throw Error();
    return brain(name, args);
  });
  connect(
    { ...firmware, list: firmware.list.filter((t) => t.name !== 'propose_firmware_fix') },
    async (name, args, live) => {
      if (
        !['compile_firmware', 'shared_serial'].includes(name) &&
        !(await approve('Share Embedded data', name))
      )
        throw Error();
      if (!live()) throw Error();
      return embedded(root, 'Jcode', name, args, live);
    },
  );
  if (web) connect(browser.protocol, (name, args) => web.run(name, args, 'jcode'));
  return tools;
}
module.exports = { hostTools };
