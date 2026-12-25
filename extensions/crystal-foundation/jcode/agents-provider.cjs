'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const runtime = require('./runtime.cjs');
const { queryBridge } = require('./agents-bridge.cjs');
const { secret } = require('../brain/scope.cjs');

// The native Agent Host runs outside the extension host. Credentials and custom
// profiles are fetched on demand from Crystal's local SecretStorage IPC bridge,
// with process.env.VILAO_API_KEY retained strictly as an offline/CLI fallback.
function createProvider({ Emitter, observableValue, resolveAgentChatContext, userDataPath }) {
  const id = 'jcode';
  const defaultModel = 'deepseek-v4.1-flash';
  const defaultBase = 'https://api.vilao.ai/v1';
  const fallbackEntry = [{ provider: id, id: defaultModel, name: defaultModel, supportsVision: false }];
  const models = observableValue('Crystal Jcode models', fallbackEntry);
  const progress = new Emitter();
  const noEvents = new Emitter();
  const sessions = new Map();
  const knownModels = new Set([defaultModel]);
  const root = path.join(userDataPath, 'crystal-agents-jcode');
  const owner = (chat, context) => resolveAgentChatContext(context, chat).owner.get();
  const record = (chat, context) => sessions.get(owner(chat, context).toString());
  const emit = (chat, action) => progress.fire({ kind: 'action', resource: chat, action });
  const metadata = (entry) => ({
    session: entry.session, chat: entry.chat, startTime: entry.startTime,
    modifiedTime: entry.modifiedTime, workingDirectory: entry.directory, project: entry.project,
  });

  async function refreshModels() {
    const res = await queryBridge(userDataPath, 'catalog');
    if (!Array.isArray(res?.models) || !res.models.length) return;
    knownModels.clear();
    const list = res.models.map((m) => {
      knownModels.add(m.id);
      return { provider: id, id: m.id, name: m.name, supportsVision: false };
    });
    if (typeof models?.set === 'function') models.set(list, undefined);
  }

  async function resolveRoute(selectedId) {
    const bridged = await queryBridge(userDataPath, 'resolve', { modelId: selectedId });
    if (bridged && typeof bridged.base === 'string' && typeof bridged.model === 'string' && /^[!-~]{6,4096}$/.test(bridged.key || '')) {
      return { profile: { base: bridged.base }, model: bridged.model, key: bridged.key };
    }
    const key = process.env.VILAO_API_KEY;
    if (/^[!-~]{6,4096}$/.test(key || '') && (!selectedId || selectedId === defaultModel)) {
      return { profile: { base: defaultBase }, model: defaultModel, key };
    }
    throw Error('Configure VILAO_API_KEY or a Custom Provider before using Jcode in Agents.');
  }

  async function close(entry) {
    if (!entry) return;
    if (entry.turn) entry.turn.cancelled = true;
    await entry.engine?.close();
    entry.engine = undefined;
  }

  void refreshModels().catch(() => {});

  const chats = {
    async createChat(chat, context, options) {
      const session = owner(chat, context);
      const key = session.toString();
      const existing = sessions.get(key);
      if (existing && existing.chat.toString() !== chat.toString()) throw Error('Jcode supports one chat per session.');
      const directory = options?.workingDirectories?.[0];
      if (directory && (directory.scheme !== 'file' || directory.authority)) throw Error('Choose a local folder.');
      await refreshModels().catch(() => {});
      if (!existing) {
        const now = Date.now();
        sessions.set(key, {
          session, chat, directory, project: options?.project,
          selectedModel: defaultModel,
          startTime: now, modifiedTime: now, uid: randomUUID(), turns: [],
        });
      }
      return { project: options?.project, resolvedWorkingDirectory: directory };
    },
    async sendMessage(chat, prompt, _directories, attachments, turnId, _client, clientType, context) {
      const entry = record(chat, context ?? (typeof clientType === 'string' ? undefined : clientType));
      if (!entry || entry.turn || !turnId || attachments?.length || typeof prompt !== 'string' ||
          !prompt.trim() || prompt.length > 24000 || secret.test(prompt))
        throw Error('Jcode could not start this turn.');
      const route = await resolveRoute(entry.selectedModel || defaultModel);
      if (prompt.includes(route.key)) throw Error('Jcode could not start this turn.');
      const turn = { cancelled: false };
      entry.turn = turn;
      const active = () => entry.turn === turn && !turn.cancelled;
      const started = Date.now();
      try {
        if (!entry.engine || entry.engineRoute !== route.profile.base + '|' + route.model) {
          await entry.engine?.close();
          entry.engine = undefined;
          fs.mkdirSync(root, { recursive: true });
          const engine = await runtime.open({
            home: runtime.stateDirectory(root, entry.uid), profile: route.profile, model: route.model, key: route.key,
            id: entry.engineRoute === route.profile.base + '|' + route.model ? entry.engineId : undefined,
            tools: [], valid: () => entry.turn ? !entry.turn.cancelled : true,
          });
          if (!active()) { await engine.close(); return; }
          entry.engine = engine;
          entry.engineId = engine.id;
          entry.engineRoute = route.profile.base + '|' + route.model;
        }
        let output = '';
        const status = await entry.engine.send(prompt, [], event => {
          if (event.type === 'text_delta') output += event.text;
          if (event.type === 'text_replace') output = event.text;
        });
        if (!active() || status === 'Cancelled') return;
        if (status !== 'Complete' || !output.trim()) throw Error('Jcode did not return a complete response.');
        const part = { kind: 'markdown', id: randomUUID(), content: output };
        emit(chat, { type: 'chat/responsePart', turnId, part });
        const duration = Date.now() - started;
        entry.modifiedTime = Date.now();
        entry.turns.push({ id: turnId, message: { text: prompt }, responseParts: [part], state: 'complete' });
        emit(chat, { type: 'chat/turnComplete', turnId, duration });
      } catch (error) {
        const wasActive = active();
        await close(entry);
        if (wasActive) throw Error(runtime.failure(error));
      } finally {
        if (entry.turn === turn) entry.turn = undefined;
      }
    },
    async abort(chat, context) {
      const entry = record(chat, context);
      if (!entry?.turn) return;
      await close(entry);
    },
    async releaseChat(chat, context) { await close(record(chat, context)); },
    async disposeChat(chat, context) {
      await close(record(chat, context));
      sessions.delete(owner(chat, context).toString());
    },
    async getMessages(chat, context) { return record(chat, context)?.turns || []; },
    getModel(chat, context) { return { id: record(chat, context)?.selectedModel || defaultModel }; },
    async changeModel(chat, model, context) {
      await refreshModels().catch(() => {});
      if (!model?.id || !knownModels.has(model.id)) throw Error('Unknown Jcode model.');
      const entry = record(chat, context);
      if (entry) entry.selectedModel = model.id;
    },
    async changeAgent(_chat, agent) { if (agent) throw Error('Jcode uses its default agent.'); },
  };

  return {
    id, models, chats, agentHostCapabilities: { workspaceConversion: false },
    getDescriptor: () => ({ provider: id, displayName: 'Jcode', description: 'Crystal Jcode · conversation only' }),
    onDidChatProgress: progress.event,
    onDidDiscoverChats: noEvents.event,
    onDidMaterializeChat: noEvents.event,
    onDidChangeChatData: noEvents.event,
    onDidSpawnChat: noEvents.event,
    async getChatMetadata(chat, context) { const entry = record(chat, context); return entry && metadata(entry); },
    async listChatsToMigrate() { return []; },
    async materializeChat(chat, context, data) {
      if (data || !record(chat, context)) throw Error('This Jcode preview cannot restore native chats across restarts.');
    },
    async resolveChatConfig(params) { return { schema: { type: 'object', properties: {} }, values: params.config ?? {} }; },
    async chatConfigCompletions() { return { items: [] }; },
    async getChatCustomizations() { return []; },
    getProtectedResources() { return []; },
    async authenticate() { return false; },
    async setWorkingDirectory() { throw Error('Create a new Jcode session to change its folder.'); },
    respondToUserInputRequest() {},
    respondToPermissionRequest() {},
    // The host assigns its tool catalog to this handle. Do not forward it
    // into the managed runtime without a separate project approval bridge.
    getOrCreateActiveClient(_chat, _context, client) {
      return { ...client, tools: [], customizations: [] };
    },
    removeActiveClient() {},
    onClientToolCallComplete() {},
    async shutdown() { await Promise.all([...sessions.values()].map(close)); },
    dispose() { progress.dispose(); noEvents.dispose(); },
  };
}

module.exports = { createProvider };
