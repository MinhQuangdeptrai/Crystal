'use strict';
const { randomUUID } = require('node:crypto');
const { secret } = require('../brain/scope.cjs');
const VILAO = 'https://api.vilao.ai/v1';
const modelId = (value) =>
  typeof value === 'string' && /^[a-zA-Z0-9][\w.:/@+-]{0,159}$/.test(value) && !secret.test(value);
function normalize(value) {
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/[A-Za-z0-9._/-]*$/.test(url.pathname) ||
    secret.test(value)
  )
    throw Error('Invalid endpoint');
  return url.href.replace(/\/+$/, '');
}
async function discover(base, key) {
  const response = await fetch(normalize(base) + '/models', {
    method: 'GET',
    headers: { Authorization: 'Bearer ' + key },
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw Error('HTTP ' + response.status);
  }
  let size = 0;
  const buffers = [];
  for await (const chunk of response.body) {
    if ((size += chunk.length) > 2 * 1024 * 1024) throw Error('Oversized catalog');
    buffers.push(chunk);
  }
  const rows = JSON.parse(Buffer.concat(buffers)).data;
  if (!Array.isArray(rows)) throw Error('Unknown catalog');
  return [...new Set(rows.map((r) => r?.id).filter((s) => modelId(s) && !s.includes(key)))].slice(0, 1000);
}
function providers(context, window) {
  const state = 'crystal.jcode.profiles.v1';
  const list = () => context.globalState.get(state, []);
  const secretId = (p) => 'crystal.provider.' + p.id;
  const usable = (key) => typeof key === 'string' && /^[!-~]{6,4096}$/.test(key);
  const builtin = {
    id: 'vilao-env',
    base: VILAO,
    name: 'Vilao · environment',
    models: ['deepseek-v4.1-flash'],
  };
  const all = () => (usable(process.env.VILAO_API_KEY) ? [...list(), builtin] : list());
  async function credential(p) {
    const key =
      p.id === builtin.id && p.base === VILAO
        ? process.env.VILAO_API_KEY
        : await context.secrets.get(secretId(p));
    if (!usable(key)) throw Error('Missing key');
    return key;
  }
  async function save(p, previous) {
    const next = list().filter((row) => row.id !== previous?.id && row.id !== p.id);
    await context.globalState.update(state, [p, ...next]);
    if (previous && previous.id !== p.id) await context.secrets.delete(secretId(previous));
  }
  async function edit(previous) {
    const ask = (title, value, validateInput) =>
      window.showInputBox({ title, value, validateInput, ignoreFocusOut: true });
    const name = await ask('Provider name', previous?.name || 'Vilao', (s) =>
      !s.trim() || s.length > 60 || secret.test(s) ? 'Enter a short display name.' : undefined,
    );
    if (!name) return;
    const url = await ask('OpenAI-compatible HTTPS base URL', previous?.base || VILAO, (s) => {
      try {
        normalize(s);
      } catch {
        return 'HTTPS required. Remove credentials, queries and fragments.';
      }
    });
    if (!url) return;
    const base = normalize(url);
    const raw = await ask(
      'Model IDs · separate with commas or leave blank to discover',
      previous?.models.join(', ') || (base === VILAO ? 'deepseek-v4.1-flash' : ''),
      (s) => (s.trim() && !s.split(',').every((i) => modelId(i.trim())) ? 'Check each model ID.' : undefined),
    );
    if (raw === undefined) return;
    const models = [
      ...new Set(
        raw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ];
    const keep = previous?.base === base;
    const key = await window.showInputBox({
      title: 'API key for ' + base,
      password: true,
      ignoreFocusOut: true,
      prompt: keep ? 'Leave blank to keep the saved key.' : 'Stored in Crystal SecretStorage.',
      validateInput: (s) => (usable(s) || (keep && !s) ? undefined : 'Enter a valid API key.'),
    });
    if (key === undefined) return;
    const profile = { id: keep ? previous.id : randomUUID(), base, name: name.trim(), models };
    const actual = key || (await credential(previous));
    if (JSON.stringify(profile).includes(actual)) throw Error('Invalid profile');
    if (key) await context.secrets.store(secretId(profile), key);
    await save(profile, previous);
    return profile;
  }
  const priceKey = (id, model) => 'crystal.jcode.pricing.' + id + '.' + model;
  const pricing = (id, model) => context.globalState.get(priceKey(id, model));
  async function manage() {
    const add = { label: '$(add) Add provider', detail: 'Vilao or another OpenAI-compatible endpoint' };
    const row = await window.showQuickPick(
      [add, ...all().map((p) => ({ label: p.name, detail: p.base, p }))],
      { title: 'Custom Providers · Jcode', placeHolder: 'Select a profile to test, discover models or edit' },
    );
    if (!row) return;
    if (!row.p) return edit();
    const p = row.p;
    const fixed = p.id === builtin.id;
    const action = await window.showQuickPick(
      [
        'Test connection & discover models',
        'Set model pricing',
        ...(fixed ? [] : ['Edit profile', 'Delete profile']),
      ],
      { title: p.name + ' · ' + p.base },
    );
    if (!action) return;
    if (action === 'Set model pricing') {
      const model = await window.showQuickPick(p.models, { title: 'Estimate cost for model' });
      if (!model) return;
      const raw = await window.showInputBox({
        title: 'USD per million tokens, input and output separated by a comma',
        prompt: 'Leave empty to clear pricing.',
        value: pricing(p.id, model)?.join(', ') || '',
        validateInput: (s) =>
          s && !/^\d+(?:\.\d+)?\s*,\s*\d+(?:\.\d+)?$/.test(s) ? 'Enter two prices.' : undefined,
      });
      if (raw !== undefined)
        await context.globalState.update(priceKey(p.id, model), raw ? raw.split(',').map(Number) : undefined);
      return;
    }
    if (action === 'Edit profile') return edit(p);
    if (action === 'Delete profile') {
      if (
        (await window.showWarningMessage(
          'Remove ' + p.name + ' and its API key?',
          { modal: true },
          'Remove',
        )) === 'Remove'
      ) {
        await context.globalState.update(
          state,
          list().filter((i) => i.id !== p.id),
        );
        await context.secrets.delete(secretId(p));
      }
      return;
    }
    try {
      const ids = await discover(p.base, await credential(p));
      if (!fixed) await save({ ...p, models: [...new Set([...p.models, ...ids])] });
      void window.showInformationMessage(
        p.name +
          ' connected · ' +
          ids.length +
          ' models found.' +
          (fixed ? ' Add a saved profile to customize models.' : ''),
      );
    } catch (e) {
      const code = /^HTTP (\d{3})$/.exec(e.message)?.[1];
      void window.showWarningMessage(
        'Model discovery failed' +
          (code ? ' (HTTP ' + code + ')' : '') +
          '. Verify access or enter model IDs manually.',
      );
    }
  }
  return { all, credential, manage, pricing };
}
module.exports = { providers, normalize, discover, modelId, VILAO };
