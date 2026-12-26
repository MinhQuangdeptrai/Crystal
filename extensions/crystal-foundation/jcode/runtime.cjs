'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createHash, randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');
const { setTimeout: wait } = require('node:timers/promises');
const { Turn } = require('./turn.cjs');
const { owned } = require('./job.cjs');
const pin = require('./pin.json');

const hash = (data) => createHash('sha256').update(data).digest('hex');
const verifyCache = new Map();
function fileStamp(st) {
  return [st.ino, st.size, st.mtimeNs, st.ctimeNs].join(':');
}
async function verify(dir) {
  const realDir = fs.realpathSync.native(dir);
  const manifest = await fs.promises.readFile(path.join(realDir, 'inventory.json'));
  const manifestHash = hash(manifest);
  if (manifestHash !== pin.tree) throw Error('Integrity');
  const expected = JSON.parse(manifest);
  const cached = verifyCache.get(realDir);
  const nextStamps = new Map();
  let canReuseStamps = cached?.manifestHash === manifestHash;
  const entries = await fs.promises.readdir(realDir, { recursive: true });
  const seen = new Set();
  for (const name of entries) {
    const file = path.join(realDir, name);
    const st = await fs.promises.lstat(file, { bigint: true });
    if (st.isSymbolicLink()) throw Error('Integrity');
    if (st.isDirectory() || name === 'inventory.json') continue;
    const key = name.replaceAll('\\', '/');
    if (!Object.hasOwn(expected, key)) throw Error('Integrity');
    const stamp = fileStamp(st);
    nextStamps.set(key, stamp);
    seen.add(key);
    if (canReuseStamps && cached.stamps.get(key) === stamp) continue;
    canReuseStamps = false;
    const h = createHash('sha256');
    if (st.size < 1024n * 1024n) h.update(await fs.promises.readFile(file));
    else for await (const data of fs.createReadStream(file)) h.update(data);
    if (h.digest('hex') !== expected[key]) {
      verifyCache.delete(realDir);
      throw Error('Integrity');
    }
  }
  if (seen.size !== Object.keys(expected).length) {
    verifyCache.delete(realDir);
    throw Error('Integrity');
  }
  verifyCache.set(realDir, { manifestHash, stamps: nextStamps });
}
// Windows subprocess cwd and upstream SQLite filenames must fit MAX_PATH.
function stateDirectory(storage, uid) {
  return path.join(
    process.env.LOCALAPPDATA,
    'Crystal',
    'Jcode',
    hash(JSON.stringify([storage.toLowerCase(), uid])).slice(0, 40),
  );
}
function environment(home, run) {
  const env = {};
  for (const name of [
    'SYSTEMROOT',
    'WINDIR',
    'SystemDrive',
    'COMSPEC',
    'TEMP',
    'TMP',
    'USERNAME',
    'NUMBER_OF_PROCESSORS',
    'PROCESSOR_ARCHITECTURE',
  ]) {
    if (process.env[name]) env[name] = process.env[name];
  }
  return {
    ...env,
    PATH: path.join(env.SYSTEMROOT, 'System32'),
    HOME: home,
    USERPROFILE: home,
    APPDATA: home,
    LOCALAPPDATA: home,
    JCODE_HOME: home,
    JCODE_RUNTIME_DIR: run,
    JCODE_SOCKET: path.join(run, 'daemon.sock'),
    JCODE_API_SOCKET: path.join(run, 'api.sock'),
    JCODE_NO_AUTO_UPDATE: '1',
    JCODE_NO_TELEMETRY: '1',
    DO_NOT_TRACK: '1',
    JCODE_DISABLE_CLAUDE_MCP: '1',
    JCODE_HOOKS_DISABLED: '1',
    JCODE_WAKE_MODE: 'off',
    JCODE_MAX_RETRIES: '1',
    JCODE_RETRY_BACKOFF_CAP_SECS: '5',
    JCODE_STREAM_IDLE_TIMEOUT_SECS: '90',
    JCODE_SERVERLESS: '0',
    CRYSTAL_AGENT_DEPTH: String(Math.max(0, Number(process.env.CRYSTAL_AGENT_DEPTH) || 0) + 1),
  };
}
// An exclusive SQLite transaction is released by Windows on abrupt host termination.
function acquire(home) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(path.join(home, 'owner.sqlite'));
  try {
    db.exec('PRAGMA busy_timeout=0; BEGIN EXCLUSIVE;');
  } catch {
    db.close();
    throw Error('Session already open');
  }
  return () => db.close();
}
const gates = new Map();
const limited = /429|rate.limit|too many requests|quota/i;
function cooldown(base, error, now = Date.now()) {
  const last = gates.get(base);
  if (error && limited.test(String(error))) {
    const seconds = last && now - last.until < 120000 ? Math.min(60, last.seconds * 2) : 5;
    gates.set(base, { seconds, until: now + seconds * 1000 });
  }
  return Math.max(0, Math.ceil(((gates.get(base)?.until || 0) - now) / 1000));
}
function failure(e) {
  const msg = String(e?.message || e);
  if (msg === 'Session already open')
    return 'Session is active in another tab or window. Close it there first.';
  if (/^Cooldown [0-9]+$/.test(msg))
    return 'Provider rate limit. Wait ' + msg.split(' ')[1] + ' seconds before sending.';
  if (/interrupted|ECONN|network|socket|disconnect/i.test(msg))
    return 'Connection interrupted. Review history before sending again.';
  if (limited.test(msg)) return 'Provider rate limit. Wait before sending again.';
  if (/401|403|unauthorized|forbidden/i.test(msg))
    return 'Provider rejected access. Check the key and model.';
  if (msg === 'startup')
    return 'Managed Jcode did not start. Check Windows path length and application permissions.';
  if (/integrity/i.test(msg)) return 'Managed Jcode failed verification. Reinstall Crystal.';
  if (/model mismatch/i.test(msg)) return 'Jcode selected a different model or provider. Request blocked.';
  if (/timeout|timed out/i.test(msg)) return 'Request timed out. Check the session before retrying.';
  return 'Jcode request failed. Check the connection, model and managed runtime.';
}
// The daemon may acknowledge subscription before it can supply the saved
// session identity. Never configure tools or dispatch a turn on that channel.
class IncompleteAttachment extends Error {}
async function attach(client, id, cwd) {
  let prior;
  try {
    prior = await client.attachSession(id);
  } catch (e) {
    if (/denied|unauthori[sz]ed|forbidden|permission|not found/i.test(e?.message)) throw e;
    throw new IncompleteAttachment('Jcode attachment interrupted');
  }
  if ((prior?.session_id && prior.session_id !== id) || (prior?.working_dir && prior.working_dir !== cwd))
    throw Error('Session identity mismatch');
  if (prior?.session_id !== id || prior?.working_dir !== cwd)
    throw new IncompleteAttachment('Jcode attachment interrupted');
}

async function open(options) {
  if (Number(process.env.CRYSTAL_AGENT_DEPTH || 0) >= 2) {
    throw Error('Recursive Jcode agent spawning blocked.');
  }
  try {
    return await connect(options);
  } catch (error) {
    // Retry only attachment to an existing id after the private transport has closed.
    // This scope never calls run(), creates a replacement session or replays a tool.
    if (
      !options.id ||
      !options.valid() ||
      (!(error instanceof IncompleteAttachment) && !/timeout|timed out|session is busy/i.test(error.message))
    )
      throw error;
    options.onReconnect?.();
    await wait(450);
    if (!options.valid()) throw error;
    return connect(options);
  }
}
// A Windows job may exit between Jcode's rename to .bak and its snapshot
// replacement. Restore only a missing main file. The pinned runtime owns journal loading.
function recoverSnapshot(home, id, model) {
  if (!id || !/^session_[\w-]{1,160}$/.test(id)) return false;
  const dir = path.join(home, 'sessions');
  const target = path.join(dir, id + '.json'),
    backup = path.join(dir, id + '.bak');
  if (fs.existsSync(target) || !fs.existsSync(backup)) return false;
  // Packaged launchers can redirect LocalAppData to a per-package LocalCache.
  // Resolve the owned home, then require the exact private subtree.
  const expected = path.join(fs.realpathSync.native(home), 'sessions');
  if (fs.lstatSync(home).isSymbolicLink() || fs.lstatSync(dir).isSymbolicLink())
    throw Error('Recovery conflict');
  const journal = path.join(dir, id + '.journal.jsonl');
  for (const f of [backup, journal]) {
    const stat = fs.lstatSync(f);
    if (
      !stat.isFile() ||
      stat.nlink !== 1 ||
      !stat.size ||
      stat.size > 32 * 1024 * 1024 ||
      fs.realpathSync.native(f) !== path.join(expected, path.basename(f))
    )
      throw Error('Recovery conflict');
  }
  const bytes = fs.readFileSync(backup);
  const info = JSON.parse(bytes.toString('utf8'));
  if (
    info.id !== id ||
    info.model !== model ||
    info.provider_key !== 'openai-compatible' ||
    info.working_dir !== path.join(home, 'work') ||
    !Array.isArray(info.messages)
  )
    throw Error('Recovery conflict');
  const staged = path.join(dir, randomUUID() + '.recover');
  fs.writeFileSync(staged, bytes, { flag: 'wx', mode: 0o600 });
  try {
    fs.linkSync(staged, target);
  } finally {
    fs.unlinkSync(staged);
  }
  return true;
}
async function connect({
  dir = path.join(__dirname, 'runtime'),
  home,
  profile,
  model,
  key,
  id,
  tools,
  valid,
}) {
  await verify(dir);
  const { JcodeClient } = await import(pathToFileURL(path.join(dir, 'dist/index.js')).href);
  const run = path.join(home, randomUUID());
  const cwd = path.join(home, 'work');
  fs.mkdirSync(home, { recursive: true });
  const release = acquire(home);
  let interrupt, closing;
  const env = environment(home, run);
  const children = new Set();
  let client,
    closed = false,
    active = false,
    cancelled = false;
  const start = (exe, args, vars) => {
    const child = spawn(...owned(path.join(dir, exe), args), {
      env: vars,
      cwd,
      windowsHide: true,
      stdio: 'ignore',
    });
    children.add(child);
    child.once('error', () => children.delete(child));
    child.once('exit', () => {
      children.delete(child);
      if (!closed) void close();
    });
  };
  function close() {
    return (closing ??= shutdown().finally(release));
  }
  async function shutdown() {
    interrupt?.(Error('Disconnected'));
    closed = true;
    if (client && id && children.size === 2) {
      // Detach before terminating our private processes so pending session writes can settle.
      await Promise.race([
        (async () => {
          if (active) await client.cancel(id);
          await client.detachSession(id);
          await wait(300);
        })().catch(() => {}),
        wait(1500, undefined, { ref: false }),
      ]);
    }
    await client?.close().catch(() => {});
    await Promise.all(
      [...children].map(
        (child) =>
          new Promise((resolve) => {
            child.once('exit', resolve);
            if (!child.kill()) resolve();
          }),
      ),
    );
    // Only remove the unique, private runtime subdirectory created by this launch.
    if (path.dirname(run) === home && fs.existsSync(run) && !fs.lstatSync(run).isSymbolicLink())
      await fs.promises.rm(run, { recursive: true, force: true, maxRetries: 2 }).catch(() => {});
  }
  try {
    if (!valid()) throw Error();
    recoverSnapshot(home, id, model);
    fs.mkdirSync(run);
    fs.mkdirSync(cwd, { recursive: true });
    fs.writeFileSync(path.join(home, 'mcp.json'), '{"mcpServers":{}}');
    start(
      'jcode.exe',
      [
        '--no-update',
        '--no-selfdev',
        '--provider',
        'openai-compatible',
        '--model',
        model,
        'serve',
        '--temporary-server',
        '--owner-pid',
        String(process.pid),
      ],
      {
        ...env,
        JCODE_PROVIDER: 'openai-compatible',
        JCODE_MODEL: model,
        JCODE_OPENAI_COMPAT_DEFAULT_MODEL: model,
        JCODE_OPENAI_COMPAT_API_BASE: profile.base,
        JCODE_OPENAI_COMPAT_API_KEY_NAME: 'CRYSTAL_PROVIDER_KEY',
        CRYSTAL_PROVIDER_KEY: key,
      },
    );
    start('bridge.exe', [env.JCODE_API_SOCKET, env.JCODE_SOCKET], env);
    for (let i = 0; i < 80; i++) {
      if (!valid() || children.size !== 2 || closed) throw Error('startup');
      await wait(125);
      try {
        client = await JcodeClient.connect({
          socketPath: env.JCODE_API_SOCKET,
          clientName: 'Crystal',
          requestTimeoutMs: 12000,
        });
        break;
      } catch (e) {
        if (i === 79) throw e;
      }
    }
    if (closed || !valid()) {
      await client.close();
      throw Error();
    }
    let turn;
    const policy = {
      enabled: [],
      custom: tools.map((tool) => ({
        ...tool,
        async execute(input, ctx) {
          const current = turn;
          if (!current || !active || closed || cancelled || !valid())
            return { output: '', error: 'Inactive turn.' };
          const call = current.begin(tool.name, input);
          const result = await tool.execute(input, ctx);
          current.finish(call, result);
          return result;
        },
      })),
    };
    if (id) {
      await attach(client, id, cwd);
      // The bridge reports attached before restore-time subscription and catalog
      // traffic has drained. Confirm the resumed channel with a read before replacing
      // its tool set. No turn is allowed until policy and routing checks finish.
      await wait(500);
      if (!valid() || closed) throw Error('Disconnected');
      await inspect(() => client.getHistory(id));
      await client.configureTools(id, policy);
    } else {
      const session = await client.createSession({ workingDir: cwd, tools: policy });
      id = session.session_id;
    }
    // A restored session may briefly be busy while Jcode loads its journal.
    async function inspect(read) {
      for (let i = 0; ; i++)
        try {
          return await read();
        } catch (e) {
          if (i >= 12 || closed || !valid() || !/session is busy/i.test(e.message)) throw e;
          await wait(150);
        }
    }
    const actual = (await inspect(() => client.listTools(id))).map((t) => t.name).sort();
    if (JSON.stringify(actual) !== JSON.stringify(tools.map((t) => t.name).sort()))
      throw Error('Unexpected tools');
    const route = await inspect(() => client.getRuntimeInfo(id));
    if (route.model !== model || route.provider !== 'OpenAI-compatible') throw Error('model mismatch');
    const history = await inspect(() => client.getHistory(id));
    const redact = (text) => String(text).replaceAll(key, '[redacted]');
    return {
      id,
      close,
      history: history
        .filter((r) => r.role === 'user' || (r.role === 'assistant' && String(r.content ?? '').length > 0))
        .map((r) => ({ role: r.role, content: redact(r.content) })),
      async cancel() {
        if (!active || closed) return;
        cancelled = true;
        try {
          await client.cancel(id);
          interrupt?.(Error('Cancelled'));
        } catch {
          await close();
        }
      },
      async compact() {
        if (active || closed || !valid()) throw Error('Session busy or closed');
        const message = await client.compact(id);
        const latest = await inspect(() => client.getHistory(id));
        return {
          message: redact(message || 'Context compacted'),
          history: latest
            .filter((r) => r.role === 'user' || (r.role === 'assistant' && String(r.content ?? '').length > 0))
            .map((r) => ({ role: r.role, content: redact(r.content) })),
        };
      },
      async queue(text) {
        if (!active || closed || cancelled || !valid() || typeof text !== 'string' || !text.trim() || text.includes(key))
          throw Error('Cannot queue message right now');
        await client.softInterrupt(id, text.trim());
      },
      async send(prompt, images, emit) {
        if (active || closed || !valid() || prompt.includes(key)) throw Error();
        active = true;
        cancelled = false;
        let outcome, stopped, timer;
        const remaining = cooldown(profile.base);
        if (remaining) {
          active = false;
          throw Error('Cooldown ' + remaining);
        }
        try {
          turn = new Turn();
          const watchdog = new Promise((_, reject) => {
            interrupt = reject;
            timer = setTimeout(() => {
              reject(Error('Request timeout'));
              void client.cancel(id).catch(close);
            }, 360000);
          });
          const result = await Promise.race([
            watchdog,
            client.run(id, prompt, {
              images,
              onEvent: (e) => {
                if (!valid() || closed || cancelled || !active) return;
                // The agent has a second network recovery loop after provider retries.
                // Interrupt during its backoff, before the ambiguous POST can be sent again.
                if (e.ev === 'connection_phase' && /retry|reconnect|waiting.*network/i.test(e.phase)) {
                  interrupt?.(Error('Network interrupted'));
                  void client.cancel(id).catch(close);
                  return;
                }
                switch (e.ev) {
                  case 'permission_request':
                    void client.respondToPermission(id, e.request_id, 'deny').catch(close);
                    break;
                  case 'reasoning_delta':
                  case 'text_delta':
                  case 'text_replace':
                    emit({ type: e.ev, text: redact(e.text), messageId: e.message_id });
                    break;
                  case 'tool_start':
                  case 'tool_exec':
                  case 'tool_done':
                    emit({ type: e.ev, name: e.name, call: e.call_id, failed: !!e.error });
                    break;
                  case 'token_usage':
                    emit({ type: e.ev, input: e.input, output: e.output });
                    break;
                  case 'soft_interrupt_injected':
                    emit({ type: 'queued_delivered' });
                    break;
                  case 'turn_stopped':
                    stopped = e.message;
                    break;
                  case 'turn_done':
                    outcome = e;
                    break;
                }
              },
            }),
          ]);
          if (cancelled) return 'Cancelled';
          if (!outcome || outcome.success === false || stopped)
            throw Error(stopped || result.stopMessage || 'Interrupted');
          return turn.summary(result.toolCalls);
        } catch (e) {
          if (cancelled) return 'Cancelled';
          const delay = cooldown(profile.base, e);
          if (delay) throw Error('Cooldown ' + delay);
          throw e;
        } finally {
          turn = undefined;
          clearTimeout(timer);
          interrupt = undefined;
          active = false;
        }
      },
    };
  } catch (e) {
    await close();
    throw e;
  }
}
module.exports = { attach, recoverSnapshot, cooldown, stateDirectory, open, verify, environment, failure };
