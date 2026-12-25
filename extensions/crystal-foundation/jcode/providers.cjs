'use strict';
const { randomUUID } = require('node:crypto');
const { secret } = require('../brain/scope.cjs');
const VILAO = 'https://api.vilao.ai/v1';
const modelId = (value) =>
  typeof value === 'string' && /^[a-zA-Z0-9][\w.:/@+-]{0,159}$/.test(value) && !secret.test(value);
const dedupe = (list) => [...new Set((Array.isArray(list) ? list : []).filter((s) => modelId(s)))];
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
function discoveryError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}
function sanitizeMessage(msg, key) {
  let text = typeof msg === 'string' ? msg : 'Model discovery failed.';
  if (typeof key === 'string' && key.length >= 6) text = text.replaceAll(key, '[REDACTED]');
  text = text.replace(secret, '[REDACTED]');
  return text.slice(0, 200);
}
async function discover(base, key, opts = {}) {
  const fetchImpl = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : fetch;
  const timeoutMs = Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0 ? opts.timeoutMs : 12000;
  let url;
  try {
    url = normalize(base) + '/models';
  } catch {
    throw discoveryError('INVALID_ENDPOINT', 'Invalid HTTPS endpoint URL.');
  }
  let response;
  try {
    response = await fetchImpl(url, {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError' || err?.code === 'TIMEOUT') {
      throw discoveryError('TIMEOUT', 'Model discovery timed out. Check network connectivity.');
    }
    throw discoveryError('NETWORK_ERROR', 'Could not reach provider endpoint.');
  }
  if (!response?.ok) {
    await response?.body?.cancel?.().catch(() => {});
    const status = response?.status || 0;
    if (status === 401 || status === 403) {
      throw discoveryError('AUTH_ERROR', 'Authentication failed (HTTP ' + status + '). Check your API key.');
    }
    if (status === 429) {
      throw discoveryError('RATE_LIMIT', 'Rate limited (HTTP 429). Try again shortly.');
    }
    if (status === 404 || status === 405 || status === 501) {
      throw discoveryError(
        'UNSUPPORTED',
        'Model discovery not supported (HTTP ' + status + '). Add a model ID manually.',
      );
    }
    throw discoveryError('HTTP_ERROR', 'Model discovery failed (HTTP ' + status + ').');
  }
  let rawText;
  try {
    if (response.body && typeof response.body[Symbol.asyncIterator] === 'function') {
      let size = 0;
      const buffers = [];
      for await (const chunk of response.body) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        if ((size += buf.length) > 2 * 1024 * 1024) {
          throw discoveryError('MALFORMED', 'Malformed model catalog response (exceeded 2 MiB limit).');
        }
        buffers.push(buf);
      }
      rawText = Buffer.concat(buffers).toString('utf8');
    } else if (typeof response.text === 'function') {
      rawText = await response.text();
      if (Buffer.byteLength(rawText, 'utf8') > 2 * 1024 * 1024) {
        throw discoveryError('MALFORMED', 'Malformed model catalog response (exceeded 2 MiB limit).');
      }
    } else {
      throw discoveryError('MALFORMED', 'Malformed model catalog response.');
    }
  } catch (err) {
    if (err?.code === 'MALFORMED') throw err;
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw discoveryError('TIMEOUT', 'Model discovery timed out. Check network connectivity.');
    }
    throw discoveryError('MALFORMED', 'Malformed model catalog response.');
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw discoveryError('MALFORMED', 'Malformed model catalog response (invalid JSON).');
  }
  const rows = parsed?.data;
  if (!Array.isArray(rows)) {
    throw discoveryError('MALFORMED', 'Malformed model catalog response (missing data array).');
  }
  return [...new Set(rows.map((r) => r?.id).filter((s) => modelId(s) && !s.includes(key)))].slice(0, 1000);
}
function providers(context, window, opts = {}) {
  const state = 'crystal.jcode.profiles.v1';
  const catalogState = 'crystal.jcode.modelCatalog.v1';
  const listeners = new Set();
  const pendingFetches = new Map();
  let catalogVersion = 0;
  const emitChange = (reason) => {
    catalogVersion++;
    for (const fn of [...listeners]) {
      try {
        fn({ version: catalogVersion, reason });
      } catch {}
    }
  };
  const onChange = (fn) => {
    if (typeof fn !== 'function') return { dispose() {} };
    listeners.add(fn);
    return { dispose: () => listeners.delete(fn) };
  };
  const version = () => catalogVersion;
  const list = () => context.globalState.get(state, []);
  const catalogs = () => {
    const raw = context.globalState.get(catalogState, {});
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  };
  const secretId = (p) => 'crystal.provider.' + p.id;
  const usable = (key) => typeof key === 'string' && /^[!-~]{6,4096}$/.test(key);
  const builtin = {
    id: 'vilao-env',
    base: VILAO,
    name: 'Vilao · environment',
    models: ['deepseek-v4.1-flash'],
  };
  function entryFor(id) {
    const raw = catalogs()[id];
    return {
      discovered: dedupe(raw?.discovered),
      manual: dedupe(raw?.manual),
      verified: dedupe(raw?.verified),
      visionVerified: dedupe(raw?.visionVerified),
      fetchedAt: Number.isFinite(raw?.fetchedAt) ? raw.fetchedAt : undefined,
    };
  }
  function hydrate(p) {
    const hasCatalog = Object.prototype.hasOwnProperty.call(catalogs(), p.id);
    const entry = entryFor(p.id);
    const savedModels = dedupe(p.models);
    const discoveredModels = entry.discovered;
    const verifiedModels = entry.verified;
    const visionVerifiedModels = entry.visionVerified;
    const manualModels =
      p.id === builtin.id || hasCatalog
        ? entry.manual
        : dedupe([...entry.manual, ...savedModels.filter((m) => !discoveredModels.includes(m))]);
    let models = dedupe([...verifiedModels, ...discoveredModels, ...manualModels]);
    if (p.id === builtin.id && models.length === 0) {
      models = [...builtin.models];
    }
    return {
      ...p,
      models,
      discoveredModels,
      manualModels,
      verifiedModels,
      visionVerifiedModels,
      ...(entry.fetchedAt ? { fetchedAt: entry.fetchedAt } : {}),
    };
  }
  async function saveCatalogEntry(id, entry) {
    const next = { ...catalogs(), [id]: entry };
    await context.globalState.update(catalogState, next);
  }
  async function removeCatalogEntry(id) {
    const current = catalogs();
    if (!(id in current)) return;
    const next = { ...current };
    delete next[id];
    await context.globalState.update(catalogState, next);
  }
  const rawAll = () => (usable(process.env.VILAO_API_KEY) ? [...list(), builtin] : list());
  const all = () => rawAll().map(hydrate);
  async function credential(p) {
    const key =
      p.id === builtin.id && p.base === VILAO
        ? process.env.VILAO_API_KEY
        : await context.secrets.get(secretId(p));
    if (!usable(key)) throw Error('Missing key');
    return key;
  }
  async function save(p, previous, silent = false) {
    const stored = { id: p.id, base: p.base, name: p.name, models: dedupe(p.models) };
    const next = list().filter((row) => row.id !== previous?.id && row.id !== stored.id);
    await context.globalState.update(state, [stored, ...next]);
    if (previous && previous.id !== stored.id) {
      await context.secrets.delete(secretId(previous));
      await removeCatalogEntry(previous.id);
    }
    if (!silent) emitChange('profile_saved');
  }
  async function fetchModels(profileId, fetchOpts = {}) {
    if (pendingFetches.has(profileId)) return pendingFetches.get(profileId);
    const run = (async () => {
      const raw = rawAll().find((i) => i.id === profileId);
      if (!raw) {
        return { ok: false, profileId, code: 'NOT_FOUND', message: 'Provider profile not found.', models: [] };
      }
      const previous = hydrate(raw);
      const prevEntry = entryFor(raw.id);
      let key;
      try {
        key = await credential(raw);
      } catch {
        return {
          ok: false,
          profileId: raw.id,
          code: 'AUTH_ERROR',
          message: 'Missing or invalid API key.',
          models: previous.models,
        };
      }
      try {
        const ids = await discover(raw.base, key, {
          fetchImpl: fetchOpts.fetchImpl ?? opts.fetchImpl,
          timeoutMs: fetchOpts.timeoutMs ?? opts.timeoutMs,
        });
        const fetchedAt = Date.now();
        const nextEntry = {
          discovered: dedupe(ids),
          manual: previous.manualModels,
          verified: prevEntry.verified,
          visionVerified: prevEntry.visionVerified,
          fetchedAt,
        };
        await saveCatalogEntry(raw.id, nextEntry);
        const updated = hydrate(raw);
        if (raw.id !== builtin.id) {
          await save({ ...raw, models: updated.models }, undefined, true);
        }
        emitChange('models_fetched');
        return {
          ok: true,
          profileId: raw.id,
          count: ids.length,
          models: updated.models,
          discoveredModels: updated.discoveredModels,
          manualModels: updated.manualModels,
          verifiedModels: updated.verifiedModels,
          fetchedAt,
        };
      } catch (err) {
        return {
          ok: false,
          profileId: raw.id,
          code: err?.code || 'ERROR',
          message: sanitizeMessage(err?.message, key),
          models: previous.models,
        };
      }
    })();
    pendingFetches.set(profileId, run);
    try {
      return await run;
    } finally {
      if (pendingFetches.get(profileId) === run) pendingFetches.delete(profileId);
    }
  }
  async function addManualModel(profileId, rawId) {
    const raw = rawAll().find((i) => i.id === profileId);
    if (!raw) return { ok: false, code: 'NOT_FOUND', message: 'Provider profile not found.' };
    const id = typeof rawId === 'string' ? rawId.trim() : '';
    if (!modelId(id)) {
      return { ok: false, code: 'INVALID_MODEL', message: 'Enter a valid model ID (letters, digits, .:/@+-).' };
    }
    let key;
    try {
      key = await credential(raw);
    } catch {}
    if (key && id.includes(key)) {
      return { ok: false, code: 'INVALID_MODEL', message: 'Model ID cannot contain credentials.' };
    }
    const prevEntry = entryFor(raw.id);
    const nextEntry = {
      discovered: prevEntry.discovered,
      manual: dedupe([...prevEntry.manual, id]),
      verified: prevEntry.verified,
      visionVerified: prevEntry.visionVerified,
      ...(prevEntry.fetchedAt ? { fetchedAt: prevEntry.fetchedAt } : {}),
    };
    await saveCatalogEntry(raw.id, nextEntry);
    const updated = hydrate(raw);
    if (raw.id !== builtin.id) {
      await save({ ...raw, models: updated.models }, undefined, true);
    }
    emitChange('manual_model_added');
    return { ok: true, model: id, profile: updated };
  }
  async function markVerified(profileId, id) {
    const raw = rawAll().find((i) => i.id === profileId);
    if (!raw || !modelId(id)) return false;
    const prevEntry = entryFor(raw.id);
    if (prevEntry.verified.includes(id)) return false;
    const nextEntry = {
      discovered: prevEntry.discovered,
      manual: prevEntry.manual,
      verified: dedupe([...prevEntry.verified, id]),
      visionVerified: prevEntry.visionVerified,
      ...(prevEntry.fetchedAt ? { fetchedAt: prevEntry.fetchedAt } : {}),
    };
    await saveCatalogEntry(raw.id, nextEntry);
    emitChange('model_verified');
    return true;
  }
  async function markVisionVerified(profileId, id) {
    const raw = rawAll().find((i) => i.id === profileId);
    if (!raw || !modelId(id)) return false;
    const prevEntry = entryFor(raw.id);
    if (prevEntry.visionVerified.includes(id)) return false;
    const nextEntry = {
      discovered: prevEntry.discovered,
      manual: prevEntry.manual,
      verified: dedupe([...prevEntry.verified, id]),
      visionVerified: dedupe([...prevEntry.visionVerified, id]),
      ...(prevEntry.fetchedAt ? { fetchedAt: prevEntry.fetchedAt } : {}),
    };
    await saveCatalogEntry(raw.id, nextEntry);
    emitChange('model_vision_verified');
    return true;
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
    if (models.length) {
      const prevEntry = entryFor(profile.id);
      await saveCatalogEntry(profile.id, {
        discovered: prevEntry.discovered,
        manual: dedupe(models.filter((m) => !prevEntry.discovered.includes(m))),
        verified: prevEntry.verified,
        ...(prevEntry.fetchedAt ? { fetchedAt: prevEntry.fetchedAt } : {}),
      });
    }
    return hydrate(profile);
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
      if (raw !== undefined) {
        await context.globalState.update(priceKey(p.id, model), raw ? raw.split(',').map(Number) : undefined);
        emitChange('pricing_updated');
      }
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
        await removeCatalogEntry(p.id);
        await context.secrets.delete(secretId(p));
        emitChange('profile_deleted');
      }
      return;
    }
    const res = await fetchModels(p.id);
    if (res.ok) {
      void window.showInformationMessage(p.name + ' connected · ' + res.count + ' models found.');
    } else {
      void window.showWarningMessage(res.message || 'Model discovery failed. Previous models kept.');
    }
  }
  return {
    all,
    credential,
    manage,
    pricing,
    fetchModels,
    addManualModel,
    markVerified,
    markVisionVerified,
    onChange,
    version,
  };
}
module.exports = { providers, normalize, discover, modelId, VILAO };
