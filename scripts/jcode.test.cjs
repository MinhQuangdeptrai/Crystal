'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const { open, environment, failure, stateDirectory } = require(path.join(ext, 'jcode/runtime.cjs'));
const { providers, modelId, normalize, VILAO } = require(path.join(ext, 'jcode/providers.cjs'));
const { hostTools } = require(path.join(ext, 'jcode/tools.cjs'));
const key = 'unit-test-credential';
test('Crystal MCP callbacks query a real Brain index and enforce browser refusal', async (t) => {
  const f = fixture(t);
  const { Brain } = require(path.join(ext, 'brain/store.cjs'));
  const { query } = require(path.join(ext, 'brain/query.cjs'));
  const { controller } = require(path.join(ext, 'browser-tools.cjs'));
  fs.writeFileSync(path.join(f.root, 'main.ts'), 'export function readSensor(){ return 42; }');
  const index = new Brain({ root: f.root, storage: f.storage, trusted: true });
  let asked = 0,
    opened = false;
  const web = controller({
    allowed: () => true,
    approve: async () => {
      asked++;
      return false;
    },
    open: () => {
      opened = true;
    },
  });
  try {
    index.scan();
    const tools = hostTools({
      ...f,
      web,
      approve: async () => true,
      brain: (name, args) => query(index, name, args),
    });
    const call = (name, args) =>
      tools.find((t) => t.name === name).execute(args, { signal: new AbortController().signal });
    const result = JSON.parse(await call('find_symbol', { query: 'readSensor' }));
    assert.equal(result.items[0].path, 'main.ts');
    assert((await call('open_url', { url: 'https://example.com/' })).error);
    assert.equal(asked, 1);
    assert.equal(opened, false);
  } finally {
    web.dispose();
    index.close();
  }
});
function fixture(t) {
  const storage = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'crystal-jcode-')));
  const root = path.join(storage, 'workspace');
  fs.mkdirSync(root);
  t.after(() => fs.rmSync(storage, { recursive: true, force: true, maxRetries: 6 }));
  return {
    storage,
    root,
    key,
    valid: () => true,
    checkpoint: async () => {},
    dirty: () => false,
    exclude: () => [],
    approve: async () => false,
  };
}
test('HTTPS endpoints, clean subprocess environment and non-reflective failures', () => {
  assert.equal(normalize(VILAO + '/'), VILAO);
  const deep = stateDirectory('a'.repeat(300), 'a');
  assert(deep.length < 150);
  assert.notEqual(deep, stateDirectory('a'.repeat(300), 'b'));
  for (const url of [
    'http://example.com',
    'https://user:pwd@example.com',
    'https://example.com/?apikey=test',
    'file:///etc',
    'https://example.com/#a',
  ])
    assert.throws(() => normalize(url));
  assert(modelId('deepseek-ai/deepseek-v4.1-flash-1017'));
  assert(!modelId('--help'));
  assert(!Object.keys(environment('base', 'run')).some((n) => /API_KEY|TOKEN|VILAO/.test(n)));
  for (const status of ['429', '401', '500']) assert(!failure(Error(status + key)).includes(key));
});
test('Provider settings keep keys out of metadata, support multiple profiles and delete secrets', async () => {
  const state = new Map(),
    vault = new Map();
  let choice, values;
  const ctx = {
    globalState: { get: (k, d) => state.get(k) || d, update: (k, v) => state.set(k, v) },
    secrets: {
      get: (k) => vault.get(k),
      store: (k, v) => vault.set(k, v),
      delete: (k) => vault.delete(k),
    },
  };
  const p = providers(ctx, {
    showInputBox: () => values.shift(),
    showQuickPick: (items) => (choice ? choice(items) : items[0]),
    showWarningMessage: () => 'Remove',
  });
  for (const name of ['one', 'two']) {
    values = [name, VILAO, 'a, b, a', key];
    await p.manage();
  }
  assert.equal(vault.size, 2);
  assert(!JSON.stringify([...state.values()]).includes(key));
  assert.deepEqual(p.all()[0].models, ['a', 'b']);
  choice = (items) => (typeof items[0] === 'string' ? 'Delete profile' : items[1]);
  await p.manage();
  assert.equal(vault.size, 1);
});
test('Host contracts reject traversal, unapproved commands, secret data, stale edits and cancellation', async (t) => {
  const f = fixture(t),
    file = path.join(f.root, 'main.ino');
  fs.writeFileSync(file, 'before');
  let consent = false;
  const tools = hostTools({ ...f, approve: async () => consent });
  assert.equal(new Set(tools.map((i) => i.name)).size, tools.length);
  const call = (name, args, signal = new AbortController().signal) =>
    tools.find((i) => i.name === name).execute(args, { signal });
  assert((await call('powershell', { command: 'Write-Output test' })).error);
  assert((await call('write_file', { path: 'main.ino', text: 'after' })).error);
  assert.equal(fs.readFileSync(file, 'utf8'), 'before');
  consent = true;
  assert((await call('read_file', { path: '../escape.txt' })).error);
  assert((await call('write_file', { path: 'main.ino', text: key })).error);
  assert((await call('write_file', { path: 'main.ino', text: 'after' }, AbortSignal.abort())).error);
  assert.equal(await call('read_file', { path: 'main.ino' }), 'before');
  const racing = hostTools({
    ...f,
    approve: async () => {
      fs.writeFileSync(file, 'new');
      return true;
    },
  });
  assert(
    (
      await racing
        .find((i) => i.name === 'write_file')
        .execute({ path: 'main.ino', text: 'after' }, { signal: new AbortController().signal })
    ).error,
  );
  assert.equal(fs.readFileSync(file, 'utf8'), 'new');
});
test('Real Windows SDK and pinned managed binaries negotiate only Crystal tools without inference', async (t) => {
  const f = fixture(t);
  const dir = process.env.CRYSTAL_TEST_EXTENSION
    ? path.join(ext, 'jcode/runtime')
    : path.resolve('.crystal-local/jcode-lab/runtime');
  const session = await open({
    dir,
    home: path.join(f.storage, 'state'),
    profile: { base: 'https://example.invalid/v1' },
    model: 'deepseek-v4.1-flash',
    key,
    tools: hostTools({ ...f, web: {} }),
    valid: () => true,
  });
  try {
    assert(session.id);
    assert.deepEqual(session.history, []);
  } finally {
    await session.close();
  }
});
test('Custom chat renders provider text as inert content and emits one send', async (t) => {
  const browser = await require('../.crystal-local/m1-code-oss/node_modules/playwright').chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.evaluate(() => {
    window.sent = [];
    window.acquireVsCodeApi = () => ({ postMessage: (m) => window.sent.push(m) });
  });
  await page.setContent(
    fs.readFileSync(path.join(ext, 'jcode/chat.html'), 'utf8').replaceAll('%nonce%', 'YWJjZGVmZ2g='),
  );
  await page.evaluate(() =>
    window.postMessage({
      type: 'choices',
      options: [{ id: 'p', name: 'Provider', models: ['model'] }],
      rows: [],
      root: 'project',
    }),
  );
  await page.fill('#draft', 'question');
  await page.click('#send', { timeout: 3000 });
  assert.equal((await page.evaluate(() => window.sent.filter((m) => m.action === 'send'))).length, 1);
  await page.evaluate(() => window.postMessage({ type: 'text_delta', text: '<b>raw</b>' }));
  await page.waitForSelector('.assistant', { timeout: 2000 });
  assert.equal(await page.locator('.assistant').innerText(), '<b>raw</b>');
});
