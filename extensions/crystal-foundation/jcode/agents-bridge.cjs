'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { normalize, modelId } = require('./providers.cjs');

const usableKey = (key) => typeof key === 'string' && /^[!-~]{6,4096}$/.test(key);
const endpoint = (id) =>
  process.platform === 'win32'
    ? '\\\\.\\pipe\\crystal-agents-' + id
    : path.join(os.tmpdir(), 'ca-' + id + '.sock');

const VISION_MODEL_RE =
  /(?:gpt-4o|gpt-4\.1|gpt-4-turbo|\bo1\b|\bo3\b|o4-mini|claude-3|claude-(?:sonnet|opus|haiku)-[45]|gemini|\bvl\b|vision|pixtral|kimi-k2\.5|\bqvq\b|omniparser)/i;

function supportsVision(id, profile) {
  if (typeof profile?.vision === 'boolean') return profile.vision;
  if (Array.isArray(profile?.visionVerifiedModels) && profile.visionVerifiedModels.includes(id)) return true;
  return typeof id === 'string' && VISION_MODEL_RE.test(id);
}

function catalogModels(profiles) {
  const models = [];
  for (const profile of profiles.all()) {
    for (const model of profile.models || []) {
      if (!modelId(model)) continue;
      const isDefault = profile.id === 'vilao-env' && model === 'deepseek-v4.1-flash';
      const rates = typeof profiles.pricing === 'function' ? profiles.pricing(profile.id, model) : undefined;
      const verified = Array.isArray(profile.verifiedModels) && profile.verifiedModels.includes(model);
      const discovered = Array.isArray(profile.discoveredModels) && profile.discoveredModels.includes(model);
      const manual = Array.isArray(profile.manualModels) && profile.manualModels.includes(model);
      models.push({
        id: isDefault ? model : profile.id + '::' + model,
        name: isDefault ? model : model + ' (' + profile.name + ')',
        base: profile.base,
        model,
        profileId: profile.id,
        supportsVision: supportsVision(model, profile),
        verified,
        discovered,
        manual,
        ...(Array.isArray(rates) && rates.length === 2 ? { pricing: rates } : {}),
      });
    }
  }
  return models;
}

function findProfileModel(profiles, requestedId) {
  const all = profiles.all();
  if (!requestedId || requestedId === 'deepseek-v4.1-flash') {
    const exact = all.find((p) => p.id === 'vilao-env' && p.models.includes('deepseek-v4.1-flash'));
    if (exact) return { profile: exact, model: 'deepseek-v4.1-flash' };
    const fallback = all.find((p) => p.models.includes('deepseek-v4.1-flash'));
    if (fallback) return { profile: fallback, model: 'deepseek-v4.1-flash' };
  }
  if (typeof requestedId === 'string' && requestedId.includes('::')) {
    const sep = requestedId.indexOf('::');
    const profileId = requestedId.slice(0, sep);
    const model = requestedId.slice(sep + 2);
    const match = all.find((p) => p.id === profileId && modelId(model) && p.models.includes(model));
    if (match) return { profile: match, model };
  }
  return null;
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !/^[a-f0-9]{48}$/.test(a) || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

function serveBridge({ storageDir, profiles, getWorkspaceInfo, queryBrain, commitSnapshot, scanSnapshot }) {
  fs.mkdirSync(storageDir, { recursive: true });
  const id = crypto.randomBytes(24).toString('hex');
  const authToken = crypto.randomBytes(24).toString('hex');
  const pipe = endpoint(id);
  const file = path.join(storageDir, 'agents-bridge-' + id + '.json');
  const clients = new Set();

  const server = net.createServer((socket) => {
    clients.add(socket);
    socket.on('close', () => clients.delete(socket));
    socket.setTimeout(16000, () => socket.destroy());
    socket.setEncoding('utf8');
    let buffer = '';
    let handled = false;
    socket.on('data', async (chunk) => {
      if (handled) return;
      buffer += chunk;
      if (buffer.length > 262144) {
        socket.destroy();
        return;
      }
      const nl = buffer.indexOf('\n');
      if (nl === -1) return;
      handled = true;
      try {
        const req = JSON.parse(buffer.slice(0, nl));
        if (!safeEqualHex(req?.token, authToken)) {
          socket.end(JSON.stringify({ error: 'Unauthorized' }) + '\n');
          return;
        }
        if (req.action === 'catalog') {
          socket.end(
            JSON.stringify({
              version: typeof profiles.version === 'function' ? profiles.version() : 0,
              models: catalogModels(profiles),
            }) + '\n',
          );
          return;
        }
        if (req.action === 'fetchModels') {
          if (typeof profiles.fetchModels !== 'function') {
            socket.end(JSON.stringify({ ok: false, error: 'Unsupported' }) + '\n');
            return;
          }
          const targets =
            typeof req.profileId === 'string' && req.profileId
              ? [req.profileId]
              : profiles.all().map((p) => p.id);
          const results = [];
          for (const pid of targets) {
            results.push(await profiles.fetchModels(pid));
          }
          socket.end(
            JSON.stringify({
              ok: results.some((r) => r.ok),
              version: typeof profiles.version === 'function' ? profiles.version() : 0,
              models: catalogModels(profiles),
              results: results.map((r) => ({ profileId: r.profileId, ok: r.ok, count: r.count || 0, code: r.code })),
            }) + '\n',
          );
          return;
        }
        if (req.action === 'markVerified') {
          if (
            typeof profiles.markVerified === 'function' &&
            typeof req.profileId === 'string' &&
            typeof req.model === 'string'
          ) {
            const changed = await profiles.markVerified(req.profileId, req.model);
            socket.end(JSON.stringify({ ok: true, changed }) + '\n');
            return;
          }
          socket.end(JSON.stringify({ ok: false }) + '\n');
          return;
        }
        if (req.action === 'resolve') {
          const hit = findProfileModel(profiles, req.modelId);
          if (!hit) {
            socket.end(JSON.stringify({ error: 'Unknown model' }) + '\n');
            return;
          }
          const base = normalize(hit.profile.base);
          const key = await profiles.credential(hit.profile);
          if (!usableKey(key)) throw Error('Invalid key');
          const rates =
            typeof profiles.pricing === 'function' ? profiles.pricing(hit.profile.id, hit.model) : undefined;
          socket.end(
            JSON.stringify({
              base,
              model: hit.model,
              profileId: hit.profile.id,
              key,
              supportsVision: supportsVision(hit.model, hit.profile),
              ...(Array.isArray(rates) && rates.length === 2 ? { pricing: rates } : {}),
            }) + '\n',
          );
          return;
        }
        if (req.action === 'workspace') {
          if (typeof getWorkspaceInfo !== 'function' || typeof req.root !== 'string') {
            socket.end(JSON.stringify({ active: false }) + '\n');
            return;
          }
          const info = await getWorkspaceInfo(req.root);
          socket.end(JSON.stringify(info || { active: false }) + '\n');
          return;
        }
        const current = await getWorkspaceInfo(req.root);
        if (
          current?.active !== true ||
          current.trusted !== true ||
          JSON.stringify(req.exclude) !== JSON.stringify(current.exclude)
        )
          throw Error('Stale');
        if (req.action === 'brain') {
          if (!queryBrain) return socket.end(JSON.stringify({ handled: false }) + '\n');
          if (typeof queryBrain !== 'function' || typeof req.root !== 'string' || typeof req.name !== 'string') {
            socket.end(JSON.stringify({ error: 'Unavailable' }) + '\n');
            return;
          }
          const result = await queryBrain(req.root, req.name, req.args ?? {});
          socket.end(JSON.stringify({ result }) + '\n');
          return;
        }
        if (req.action === 'snapshotScan') {
          if (typeof scanSnapshot !== 'function' || typeof req.root !== 'string') {
            socket.end(JSON.stringify({ handled: false }) + '\n');
            return;
          }
          const res = await scanSnapshot(req.root);
          socket.end(JSON.stringify(res || { handled: false }) + '\n');
          return;
        }
        if (req.action === 'snapshotCommit') {
          if (
            !Array.isArray(current.dirtyFiles) ||
            req.rows?.some((row) =>
              current.dirtyFiles.some(
                (file) => file.toLowerCase() === path.resolve(req.root, row.file).toLowerCase(),
              ),
            )
          )
            throw Error('Dirty workspace');
          if (typeof commitSnapshot !== 'function' || typeof req.root !== 'string' || !Array.isArray(req.rows)) {
            socket.end(JSON.stringify({ handled: false }) + '\n');
            return;
          }
          const res = await commitSnapshot(req.root, req.rows);
          socket.end(JSON.stringify(res || { handled: false }) + '\n');
          return;
        }
        socket.end(JSON.stringify({ error: 'Unknown action' }) + '\n');
      } catch (e) {
        socket.end(
          JSON.stringify({ error: 'Unavailable', code: e?.message === 'Indexing' ? 'indexing' : undefined }) +
            '\n',
        );
      }
    });
    socket.on('error', () => socket.destroy());
  });
  server.maxConnections = 8;
  server.listen(pipe);
  server.unref();
  server.on('error', () => {});

  // Descriptor stores only the private pipe endpoint and ephemeral auth token, never API keys.
  const payload = JSON.stringify({ pipe, token: authToken, pid: process.pid });
  const tmp = file + '.' + id.slice(0, 12) + '.tmp';
  fs.writeFileSync(tmp, payload, { flag: 'wx', mode: 0o600 });
  fs.renameSync(tmp, file);

  let closed = false;
  return {
    file,
    pipe,
    ready: new Promise((resolve) => {
      if (server.listening) return resolve();
      server.once('listening', resolve);
      server.once('error', resolve);
    }),
    dispose() {
      if (closed) return;
      closed = true;
      for (const s of clients) s.destroy();
      server.close();
      try {
        const current = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (current?.token === authToken) fs.unlinkSync(file);
      } catch {}
    },
  };
}

function descriptorCandidates(userDataPath) {
  if (!userDataPath || !path.isAbsolute(userDataPath)) return [];
  const dirs = [path.join(userDataPath, 'User', 'globalStorage', 'crystal.crystal-foundation'), userDataPath];
  return dirs.flatMap((dir) => {
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((n) => /^agents-bridge-[a-f0-9]{48}\.json$/.test(n))
      .map((n) => path.join(dir, n));
  });
}

function isValidDescriptor(info) {
  if (!info || typeof info.token !== 'string' || !/^[a-f0-9]{48}$/.test(info.token)) return false;
  if (typeof info.pipe !== 'string') return false;
  return process.platform === 'win32'
    ? /^\\\\\.\\pipe\\crystal-agents-[a-f0-9]{48}$/.test(info.pipe)
    : /ca-[a-f0-9]{48}\.sock$/.test(info.pipe);
}

async function queryBridge(userDataPath, action, extra = {}, timeoutMs = 1200) {
  let files;
  try {
    files = descriptorCandidates(userDataPath);
  } catch {
    return null;
  }
  if (extra.root) {
    // Discover without sending file contents or requests to unrelated windows.
    const states = await Promise.all(files.map((file) => request(file, 'workspace', { root: extra.root }, 1200)));
    if (states.some((x) => !x || typeof x.active !== 'boolean')) return null;
    const matches = files.filter((_, i) => states[i].active);
    if (matches.length !== 1) return null;
    const target = matches[0];
    const state = states[files.indexOf(target)];
    const windowId = path.basename(target);
    if (extra.windowId && extra.windowId !== windowId) return null;
    if (action === 'workspace') return { ...state, windowId };
    if (
      !Array.isArray(state.dirtyFiles) ||
      !Array.isArray(state.exclude) ||
      state.trusted !== true ||
      JSON.stringify(state.exclude) !== JSON.stringify(extra.exclude)
    )
      return null;
    return request(target, action, extra, timeoutMs);
  }
  for (const file of files) {
    const result = await request(file, action, extra, timeoutMs);
    if (result) return result;
  }
  return null;
}

function request(file, action, extra, timeoutMs) {
  let info;
  try {
    const st = fs.lstatSync(file);
    if (!st.isFile() || st.isSymbolicLink() || st.size > 2048) return Promise.resolve(null);
    info = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return Promise.resolve(null);
  }
  if (!isValidDescriptor(info) || !Number.isSafeInteger(info.pid) || info.pid <= 0) return Promise.resolve(null);
  try {
    process.kill(info.pid, 0);
  } catch (e) {
    if (e.code === 'ESRCH') return Promise.resolve(action === 'workspace' ? { active: false } : null);
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    let done = false;
    let buffer = '';
    const finish = (value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(value);
    };
    const socket = net.connect(info.pipe);
    const timer = setTimeout(() => finish(null), timeoutMs);
    socket.setEncoding('utf8');
    socket.once('connect', () => {
      socket.write(JSON.stringify({ token: info.token, action, ...extra }) + '\n');
    });
    socket.on('data', (chunk) => {
      buffer += chunk;
      if (buffer.length > 524288) return finish(null);
      const nl = buffer.indexOf('\n');
      if (nl === -1) return;
      try {
        const res = JSON.parse(buffer.slice(0, nl));
        finish(res && !res.error ? res : null);
      } catch {
        finish(null);
      }
    });
    socket.once('error', () => finish(null));
    socket.once('close', () => finish(null));
  });
}

module.exports = { serveBridge, queryBridge, catalogModels, supportsVision };
