'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ext = process.env.CRYSTAL_TEST_EXTENSION || path.resolve('extensions/crystal-foundation');
const { providers, discover, VILAO } = require(path.join(ext, 'jcode/providers.cjs'));

function makeContext(initialGlobal = {}, initialSecrets = {}) {
  const globalMap = new Map(Object.entries(initialGlobal));
  const secretMap = new Map(Object.entries(initialSecrets));
  return {
    globalState: {
      get: (k, d) => (globalMap.has(k) ? structuredClone(globalMap.get(k)) : d),
      update: async (k, v) => {
        if (v === undefined) globalMap.delete(k);
        else globalMap.set(k, structuredClone(v));
      },
      keys: () => [...globalMap.keys()],
    },
    secrets: {
      get: async (k) => secretMap.get(k),
      store: async (k, v) => {
        secretMap.set(k, v);
      },
      delete: async (k) => {
        secretMap.delete(k);
      },
    },
  };
}

function makeWindow() {
  const notices = [];
  return {
    notices,
    showInformationMessage: async (m) => { notices.push({ kind: 'info', m }); },
    showWarningMessage: async (m) => { notices.push({ kind: 'warn', m }); },
    showInputBox: async () => undefined,
    showQuickPick: async () => undefined,
  };
}

function jsonResponse(body, status = 200) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
    body: {
      cancel: async () => {},
      async *[Symbol.asyncIterator]() {
        yield Buffer.from(text, 'utf8');
      },
    },
  };
}

test('discover() parses OpenAI /models catalog, deduplicates IDs, and filters secrets', async () => {
  const key = 'sk-test-secret-abcdef123456';
  let seenUrl = '';
  let seenAuth = '';
  const ids = await discover(VILAO + '/', key, {
    fetchImpl: async (url, init) => {
      seenUrl = url;
      seenAuth = init.headers.Authorization;
      return jsonResponse({
        object: 'list',
        data: [
          { id: 'deepseek-v4.1-flash' },
          { id: 'zai-org/glm-5.3-flash' },
          { id: 'deepseek-v4.1-flash' },
          { id: key },
          { id: 'bad id with spaces' },
          { id: 'qwen4-uncensored' },
        ],
      });
    },
  });
  assert.equal(seenUrl, 'https://api.vilao.ai/v1/models');
  assert.equal(seenAuth, 'Bearer ' + key);
  assert.deepEqual(ids, ['deepseek-v4.1-flash', 'zai-org/glm-5.3-flash', 'qwen4-uncensored']);
});

test('discover() classifies auth, rate-limit, unsupported, timeout, malformed, and network errors without leaking key', async () => {
  const key = 'sk-secret-value-99999999';
  const cases = [
    [() => jsonResponse({ error: key }, 401), 'AUTH_ERROR'],
    [() => jsonResponse({ error: 'forbidden' }, 403), 'AUTH_ERROR'],
    [() => jsonResponse({ error: 'slow down' }, 429), 'RATE_LIMIT'],
    [() => jsonResponse({ error: 'not found' }, 404), 'UNSUPPORTED'],
    [() => jsonResponse({ error: 'not allowed' }, 405), 'UNSUPPORTED'],
    [() => jsonResponse({ error: 'boom' }, 500), 'HTTP_ERROR'],
    [() => jsonResponse('{not-json', 200), 'MALFORMED'],
    [() => jsonResponse({ models: [] }, 200), 'MALFORMED'],
    [() => { const e = new Error('timed out ' + key); e.name = 'TimeoutError'; throw e; }, 'TIMEOUT'],
    [() => { throw new Error('ECONNRESET ' + key); }, 'NETWORK_ERROR'],
    [() => jsonResponse('x'.repeat(2 * 1024 * 1024 + 10), 200), 'MALFORMED'],
  ];
  for (const [fn, expectedCode] of cases) {
    await assert.rejects(
      discover(VILAO, key, { fetchImpl: async () => fn() }),
      (err) => {
        assert.equal(err.code, expectedCode, 'Expected ' + expectedCode + ', got ' + err.code + ': ' + err.message);
        assert.ok(!err.message.includes(key), 'API key leaked in error message');
        return true;
      },
    );
  }
});

test('providers() persists discovered/manual/verified models separately and keeps previous list on refresh failure', async () => {
  const savedKey = process.env.VILAO_API_KEY;
  process.env.VILAO_API_KEY = 'sk-env-vilao-key-123456';
  try {
    const ctx = makeContext(
      {
        'crystal.jcode.profiles.v1': [
          { id: 'custom-1', name: 'Custom Co', base: 'https://api.example.test/v1', models: ['legacy-m1'] },
        ],
      },
      { 'crystal.provider.custom-1': 'sk-custom-key-654321' },
    );
    const win = makeWindow();
    let mode = 'first';
    const mgr = providers(ctx, win, {
      fetchImpl: async () => {
        if (mode === 'first') {
          return jsonResponse({ data: [{ id: 'alpha-1' }, { id: 'beta-2' }] });
        }
        if (mode === 'fail') {
          return jsonResponse({ error: 'rate limit' }, 429);
        }
        return jsonResponse({ data: [{ id: 'alpha-1' }, { id: 'gamma-3' }] });
      },
    });

    // Fetch models for saved profile.
    const r1 = await mgr.fetchModels('custom-1');
    assert.equal(r1.ok, true);
    assert.equal(r1.count, 2);
    let p = mgr.all().find((i) => i.id === 'custom-1');
    assert.deepEqual(p.discoveredModels, ['alpha-1', 'beta-2']);
    assert.deepEqual(p.manualModels, ['legacy-m1']);
    assert.deepEqual(p.verifiedModels, []);

    // Manual add validates and rejects secret/invalid values.
    assert.equal((await mgr.addManualModel('custom-1', 'bad model')).ok, false);
    assert.equal((await mgr.addManualModel('custom-1', 'sk-custom-key-654321')).ok, false);
    const mAdd = await mgr.addManualModel('custom-1', 'manual-x');
    assert.equal(mAdd.ok, true);

    // Mark only alpha-1 verified (discovered beta-2 remains unverified).
    assert.equal(await mgr.markVerified('custom-1', 'alpha-1'), true);
    assert.equal(await mgr.markVerified('custom-1', 'alpha-1'), false);

    // Refresh failure must preserve previous discovered, manual, and verified lists.
    mode = 'fail';
    const rFail = await mgr.fetchModels('custom-1');
    assert.equal(rFail.ok, false);
    assert.equal(rFail.code, 'RATE_LIMIT');
    p = mgr.all().find((i) => i.id === 'custom-1');
    assert.deepEqual(p.discoveredModels, ['alpha-1', 'beta-2']);
    assert.deepEqual(p.manualModels, ['legacy-m1', 'manual-x']);
    assert.deepEqual(p.verifiedModels, ['alpha-1']);

    // Refresh success replaces discovered without losing manual/verified.
    mode = 'second';
    const r2 = await mgr.fetchModels('custom-1');
    assert.equal(r2.ok, true);
    p = mgr.all().find((i) => i.id === 'custom-1');
    assert.deepEqual(p.discoveredModels, ['alpha-1', 'gamma-3']);
    assert.ok(p.manualModels.includes('manual-x'));
    assert.ok(p.verifiedModels.includes('alpha-1'));
    assert.ok(!p.manualModels.includes('beta-2'));

    // Also works for built-in vilao-env profile and survives re-instantiation (restart simulation).
    mode = 'first';
    const envRes = await mgr.fetchModels('vilao-env');
    assert.equal(envRes.ok, true);
    const mgr2 = providers(ctx, win);
    const envReloaded = mgr2.all().find((i) => i.id === 'vilao-env');
    assert.deepEqual(envReloaded.discoveredModels, ['alpha-1', 'beta-2']);
    assert.deepEqual(envReloaded.models, ['alpha-1', 'beta-2']);
  } finally {
    if (savedKey === undefined) delete process.env.VILAO_API_KEY;
    else process.env.VILAO_API_KEY = savedKey;
  }
});

test('chat.html supports Fetch Models states, searchable filtering, manual add, and verified vs discovered labels', async (t) => {
  const browser = await require('./playwright-support.cjs').chromium.launch();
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
      options: [
        {
          id: 'vilao-env',
          name: 'Vilao · environment',
          models: ['deepseek-v4.1-flash', 'zai-org/glm-5.3-flash', 'custom-local'],
          verifiedModels: ['deepseek-v4.1-flash'],
          discoveredModels: ['deepseek-v4.1-flash', 'zai-org/glm-5.3-flash'],
          manualModels: ['custom-local'],
        },
      ],
      rows: [],
      root: 'proj',
    }),
  );

  // Verify provenance labels while keeping exact model values unchanged.
  const opts = await page.locator('#model option').evaluateAll((els) =>
    els.map((e) => ({ value: e.value, text: e.textContent })),
  );
  assert.deepEqual(opts, [
    { value: 'deepseek-v4.1-flash', text: 'deepseek-v4.1-flash · verified' },
    { value: 'zai-org/glm-5.3-flash', text: 'zai-org/glm-5.3-flash · discovered' },
    { value: 'custom-local', text: 'custom-local · manual' },
  ]);

  // Search filtering narrows options and keeps #send enabled/disabled appropriately.
  await page.fill('#modelFilter', 'glm');
  assert.equal(await page.locator('#model').inputValue(), 'zai-org/glm-5.3-flash');
  await page.fill('#modelFilter', 'nonexistent-xyz');
  assert.equal(await page.locator('#model').inputValue(), '');
  await page.fill('#draft', 'hello');
  assert.equal(await page.locator('#send').isDisabled(), true);
  await page.fill('#modelFilter', '');

  // Fetch Models button emits fetch_models and updates loading -> error -> ok states.
  await page.click('#fetchModels');
  assert.equal((await page.evaluate(() => window.sent.filter((m) => m.action === 'fetch_models'))).length, 1);
  await page.evaluate(() => window.postMessage({ type: 'discovery', state: 'loading', provider: 'vilao-env' }));
  await page.waitForFunction(() => document.getElementById('fetchModels')?.disabled === true, null, { timeout: 3000 });
  assert.equal(await page.locator('#fetchModels').isDisabled(), true);
  assert.equal(await page.locator('#fetchModels').innerText(), 'Fetching…');
  await page.evaluate(() =>
    window.postMessage({ type: 'discovery', state: 'error', provider: 'vilao-env', message: 'Rate limited (HTTP 429).' }),
  );
  await page.waitForFunction(() => document.getElementById('fetchModels')?.disabled === false, null, { timeout: 3000 });
  assert.equal(await page.locator('#fetchModels').isDisabled(), false);
  assert.equal(await page.locator('#discoveryStatus').getAttribute('data-state'), 'error');
  assert.match(await page.locator('#discoveryStatus').innerText(), /429/);

  // Manual add row posts add_model.
  await page.click('#addModel');
  await page.fill('#manualModelInput', 'my-custom-model');
  await page.click('#saveManualModel');
  const addMsg = await page.evaluate(() => window.sent.find((m) => m.action === 'add_model'));
  assert.deepEqual(addMsg, { action: 'add_model', provider: 'vilao-env', model: 'my-custom-model' });
});
