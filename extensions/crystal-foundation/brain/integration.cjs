'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { canonical, hash } = require('./scope.cjs');
const { list, serve } = require('./mcp.cjs');
const { validate } = require('./query.cjs');
const { types } = require('./store.cjs');
const { prefix } = require('./agent.cjs');
const { indexing } = require('./client.cjs');
const agents = ['claude', 'antigravity'];
const token = () => crypto.randomBytes(24).toString('hex');
function descriptor(storage, root, agent) {
  if (!agents.includes(agent)) throw Error('Unknown agent');
  return path.join(storage, 'integration-' + hash(canonical(root)) + '-' + agent + '.json');
}
const proposal = {
  name: 'propose_knowledge',
  description:
    'Submit a project fact for human review only when asked. Include rationale and existing relative source paths. Never include private messages or secrets.',
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['kind', 'body', 'paths'],
    properties: {
      kind: { type: 'string', enum: types },
      body: { type: 'string', minLength: 1, maxLength: 2000 },
      paths: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 12 },
    },
  },
};
function schema(mode, feedback) {
  return {
    list: [list.find((t) => t.name === 'build_task_context'), ...(feedback ? [proposal] : [])],
    validate(name, args) {
      if (name === 'build_task_context') {
        if (mode === 'hook' && args.turnHash) {
          if (!/^[a-f0-9]{64}$/.test(args.turnHash)) throw Error();
          const { turnHash, ...rest } = args;
          return validate(name, rest);
        }
        return validate(name, args);
      }
      if (
        name !== 'propose_knowledge' ||
        !feedback ||
        Object.keys(args).sort().join(',') !== 'body,kind,paths' ||
        !Array.isArray(args.paths) ||
        !args.paths.every((p) => typeof p === 'string')
      )
        throw Error('Unsupported write');
    },
  };
}
function log(storage, event) {
  const file = path.join(storage, 'brain-events.jsonl');
  if (fs.existsSync(file)) {
    const stat = fs.statSync(file);
    if (stat.size > 262144) {
      // Retain the newest ~128 KiB aligned on a newline boundary so usage history degrades gracefully.
      const keep = 131072;
      const start = Math.max(0, stat.size - keep);
      const fd = fs.openSync(file, 'r');
      let tail;
      try {
        const buf = Buffer.alloc(stat.size - start);
        const bytesRead = fs.readSync(fd, buf, 0, buf.length, start);
        const sliced = buf.subarray(0, bytesRead);
        const nl = start > 0 ? sliced.indexOf(10) : -1;
        tail = nl >= 0 ? sliced.subarray(nl + 1) : sliced;
      } finally {
        fs.closeSync(fd);
      }
      const tmp = file + '.' + token().slice(0, 12) + '.tmp';
      fs.writeFileSync(tmp, tail, { flag: 'wx', mode: 0o600 });
      try {
        fs.renameSync(tmp, file);
      } catch {
        fs.writeFileSync(file, tail, { mode: 0o600 });
        try { fs.unlinkSync(tmp); } catch {}
      }
    }
  }
  fs.appendFileSync(file, JSON.stringify(event) + '\n', { mode: 0o600 });
}
async function connect({
  root,
  storage,
  agent,
  client,
  active,
  observe,
  windowId,
  ready = () => true,
  embedded,
}) {
  const file = descriptor(storage, root, agent);
  if (!fs.existsSync(file)) return;
  const config = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (config.root !== canonical(root) || config.agent !== agent) return;
  const live = { owner: config.owner, hook: config.mcpOnly ? undefined : token(), mcp: token() };
  const bridges = [];
  let closed = false,
    previous = '',
    lastProposal = 0;
  function valid() {
    return (
      !closed &&
      active() &&
      fs.existsSync(file) &&
      JSON.parse(fs.readFileSync(file, 'utf8')).owner === config.owner
    );
  }
  function dispose() {
    closed = true;
    for (const bridge of bridges) bridge.dispose();
    try {
      if (JSON.parse(fs.readFileSync(file + '.live')).mcp === live.mcp) fs.unlinkSync(file + '.live');
    } catch {}
  }
  try {
    for (const mode of ['hook', 'mcp']) {
      if (!live[mode]) continue;
      const firmware = mode === 'mcp' && config.embedded && embedded && require('../embedded-tools.cjs');
      const run = async (name, args) => {
        const start = performance.now();
        if (!valid()) throw Error('Disconnected');
        if (firmware && firmware.names.includes(name)) {
          const result = await embedded(config.root, agent, name, args, valid);
          if (!valid()) throw Error('Disconnected');
          if (name !== 'propose_firmware_fix') return result;
          const panel = await client.call('write', {
            action: 'create',
            kind: 'firmware',
            body: args.proposal,
            paths: [result.path],
            origin: 'agent',
          });
          if (!valid()) throw Error('Disconnected');
          observe({ panel, agent });
          return { status: 'proposal', reviewRequired: true };
        }
        if (!ready()) throw Error(indexing);
        if (name === 'propose_knowledge') {
          if (Date.now() - lastProposal < 5000) throw Error('Proposal rate limit');
          lastProposal = Date.now();
          const panel = await client.call('write', {
            action: 'create',
            kind: args.kind,
            body: args.body,
            paths: args.paths,
            origin: 'agent',
          });
          if (valid()) observe({ panel, agent });
          return { status: 'proposal', reviewRequired: true };
        }

        const event = { agent, mode, at: Date.now(), status: 'unavailable', bytes: 0 };
        if (mode === 'mcp' && windowId) event.windowId = windowId;
        try {
          const delivered = await client.call('deliver', { query: args.query, budget: args.budget });
          if (!valid()) throw Error('Disconnected');
          if (!ready()) throw Error(indexing);
          const { result, scope, stale, excluded } = delivered;
          const ok = result.items.length > 0;
          if (args.turnHash) {
            const signature = hash(JSON.stringify([args.turnHash, scope, result.items]));
            if (ok && signature === previous) return { items: [] };
            previous = signature;
          }
          Object.assign(event, {
            scope,
            stale,
            excluded,
            status: ok ? 'retrieved' : 'empty',
            count: result.items.length,
            bytes:
              ok || mode === 'mcp'
                ? Buffer.byteLength((mode === 'hook' ? prefix : '') + JSON.stringify(result))
                : 0,
            elapsedMs: Math.round((performance.now() - start) * 100) / 100,
          });
          log(storage, event);
          observe({ agent, event, result });
          return result;
        } catch (e) {
          if (valid()) {
            event.status = 'unavailable';
            event.bytes = 0;
            observe({ agent, event });
          }
          throw e;
        }
      };
      const contract = schema(mode, mode === 'mcp' && config.feedback);
      if (firmware) {
        const original = contract.validate;
        contract.list.push(...firmware.list);
        contract.validate = (name, args) =>
          firmware.names.includes(name) ? firmware.validate(name, args) : original(name, args);
        contract.error =
          'Embedded operation unavailable, denied or stale. Check the trusted workspace and selected sketch.';
      }
      if (mode === 'mcp')
        contract.onList = () => {
          if (valid())
            log(storage, {
              agent,
              mode,
              at: Date.now(),
              status: 'tools-listed',
              count: contract.list.length,
            });
        };
      const bridge = serve(live[mode], run, contract);
      bridges.push(bridge);
      await require('node:events').once(bridge.server, 'listening');
      bridge.server.on('error', dispose);
    }
    if (!valid()) throw Error('Workspace closed');
    fs.writeFileSync(file + '.live', JSON.stringify(live), { mode: 0o600 });
    return { dispose, feedback: config.feedback, fallback: config.fallback, mcpOnly: config.mcpOnly };
  } catch (e) {
    dispose();
    throw e;
  }
}
module.exports = { agents, descriptor, connect, token, log };
