'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const runtime = require('./runtime.cjs');
const { hostTools } = require('./tools.cjs');
const { queryBridge, supportsVision } = require('./agents-bridge.cjs');
const { createWorkspaceManager, toolContext } = require('./agents-workspace.cjs');
const { secret } = require('../brain/scope.cjs');

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const STREAM_FLUSH_MS = 20;
const APPROVAL_MODE_KEY = 'approvalMode';

const IMAGE_EXT_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};
const ALLOWED_IMAGE_MIMES = new Set(Object.values(IMAGE_EXT_MIME));

const TOOL_LABELS = {
  workspace_files: { display: 'List files', kind: 'read' },
  search_files: { display: 'Search files', kind: 'read' },
  read_file: { display: 'Read file', kind: 'read' },
  create_directory: { display: 'Create directory', kind: 'write' },
  create_file: { display: 'Create file', kind: 'write' },
  write_file: { display: 'Write file', kind: 'write' },
  edit_file: { display: 'Edit file', kind: 'write' },
  move_file: { display: 'Move file', kind: 'write' },
  delete_file: { display: 'Delete file', kind: 'write' },
  powershell: { display: 'PowerShell', kind: 'shell' },
  find_symbol: { display: 'Brain: find symbol', kind: 'mcp' },
  build_task_context: { display: 'Brain: task context', kind: 'mcp' },
  get_symbol_references: { display: 'Brain: references', kind: 'mcp' },
  project_overview: { display: 'Brain: overview', kind: 'mcp' },
  read_note: { display: 'Brain: read note', kind: 'mcp' },
  list_notes: { display: 'Brain: list notes', kind: 'mcp' },
};

function toolMeta(name, input, workspaceRoot) {
  const info = TOOL_LABELS[name] || { display: name, kind: 'mcp' };
  let permissionPath;
  if (info.kind === 'read' || info.kind === 'write') {
    if (typeof input?.path === 'string' && workspaceRoot) {
      permissionPath = path.resolve(workspaceRoot, input.path);
    } else if (workspaceRoot) {
      permissionPath = workspaceRoot;
    }
  }
  return { displayName: info.display, permissionKind: info.kind, permissionPath };
}

function pastTense(name, input, ok, denied) {
  if (denied) return `Denied ${TOOL_LABELS[name]?.display || name}`;
  const target = typeof input?.path === 'string' ? ` ${input.path}` : '';
  if (!ok) return `Failed ${TOOL_LABELS[name]?.display || name}${target}`;
  switch (name) {
    case 'read_file': return `Read${target}`;
    case 'edit_file': return `Edited${target}`;
    case 'write_file': return `Updated${target}`;
    case 'create_file': return `Created${target}`;
    case 'create_directory': return `Created directory${target}`;
    case 'delete_file': return `Deleted${target}`;
    case 'move_file': return `Moved${target} → ${input?.destination || ''}`;
    case 'workspace_files': return 'Listed workspace files';
    case 'search_files': return `Searched files for "${String(input?.query || '').slice(0, 40)}"`;
    case 'powershell': return 'Ran PowerShell command';
    default: return `Completed ${TOOL_LABELS[name]?.display || name}`;
  }
}

function makeFileUri(URI, fsPath) {
  if (URI?.file) return URI.file(fsPath);
  const normalized = fsPath.replaceAll('\\', '/').replace(/^\/+/, '');
  return {
    scheme: 'file',
    authority: '',
    fsPath,
    path: '/' + normalized,
    toString: () => 'file:///' + normalized,
  };
}

function parseUri(URI, raw) {
  if (!raw) return undefined;
  if (typeof raw === 'object' && raw.scheme) return raw;
  if (URI?.parse) return URI.parse(raw);
  if (typeof raw === 'string' && raw.startsWith('file:')) {
    const p = decodeURIComponent(raw.replace(/^file:\/\/\/?/, ''));
    const fsPath = process.platform === 'win32' ? p.replaceAll('/', '\\') : '/' + p;
    return makeFileUri(URI, fsPath);
  }
  return { scheme: 'ahp-session', path: String(raw), toString: () => String(raw) };
}

function encodeBacking(entry) {
  return JSON.stringify({
    uid: entry.uid,
    sdkSessionId: entry.engineId || entry.uid,
    ...(entry.selectedModel ? { model: { id: entry.selectedModel } } : {}),
  });
}

function decodeBacking(providerData) {
  if (typeof providerData !== 'string' || !providerData) return null;
  try {
    const parsed = JSON.parse(providerData);
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.uid !== 'string' && typeof parsed.sdkSessionId !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

function atomicWriteJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.' + randomUUID().slice(0, 8) + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data), { flag: 'wx', mode: 0o600 });
  fs.renameSync(tmp, file);
}

function safeUnlink(file) {
  try { fs.unlinkSync(file); } catch {}
}

function redactSecrets(value, key) {
  if (typeof value === 'string') return key ? value.replaceAll(key, '[redacted]') : value;
  if (Array.isArray(value)) return value.map((v) => redactSecrets(v, key));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = redactSecrets(v, key);
    return out;
  }
  return value;
}

function validateAndExtractAttachments(attachments, modelSupportsVision, URI) {
  if (!attachments || !attachments.length) return { images: [], extraText: [] };
  const images = [];
  const extraText = [];
  for (const att of attachments) {
    if (!att || typeof att !== 'object' || typeof att.type !== 'string') {
      throw Error('Jcode could not start this turn.');
    }
    if (att.type === 'embeddedResource') {
      const contentType = String(att.contentType || '').toLowerCase();
      if (!ALLOWED_IMAGE_MIMES.has(contentType)) {
        throw Error('Only PNG, JPEG or WebP images are supported.');
      }
      if (!modelSupportsVision) {
        throw Error('Selected model does not support image attachments.');
      }
      if (typeof att.data !== 'string' || !att.data) {
        throw Error('Invalid image attachment data.');
      }
      const bytes = Buffer.from(att.data, 'base64');
      if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) {
        throw Error('Choose an image up to 4 MB.');
      }
      images.push([contentType, bytes.toString('base64')]);
      continue;
    }
    if (att.type === 'resource') {
      const uri = parseUri(URI, att.uri);
      const isImage =
        att.displayKind === 'image' ||
        (typeof att.contentType === 'string' && att.contentType.toLowerCase().startsWith('image/')) ||
        (uri?.fsPath && IMAGE_EXT_MIME[path.extname(uri.fsPath).toLowerCase()]);
      if (isImage) {
        if (!uri || uri.scheme !== 'file' || uri.authority || !uri.fsPath) {
          throw Error('Choose a local image file.');
        }
        const mime =
          (typeof att.contentType === 'string' && ALLOWED_IMAGE_MIMES.has(att.contentType.toLowerCase())
            ? att.contentType.toLowerCase()
            : IMAGE_EXT_MIME[path.extname(uri.fsPath).toLowerCase()]);
        if (!mime) throw Error('Only PNG, JPEG or WebP images are supported.');
        if (!modelSupportsVision) {
          throw Error('Selected model does not support image attachments.');
        }
        const st = fs.lstatSync(uri.fsPath);
        if (!st.isFile() || st.isSymbolicLink() || st.size <= 0 || st.size > MAX_IMAGE_BYTES) {
          throw Error('Choose an image up to 4 MB.');
        }
        images.push([mime, fs.readFileSync(uri.fsPath).toString('base64')]);
      } else if (uri?.scheme === 'file' && uri.fsPath) {
        const range = att.selection?.range;
        const suffix = range
          ? ` (lines ${range.start.line + 1}-${range.end.line + 1})`
          : '';
        extraText.push(`@ ${uri.fsPath}${suffix}`);
      }
      continue;
    }
    if (att.type === 'simple') {
      if (typeof att.modelRepresentation === 'string' && att.modelRepresentation.trim()) {
        extraText.push(att.modelRepresentation.trim());
      }
      continue;
    }
    throw Error('Unsupported attachment type.');
  }
  return { images, extraText };
}

function turnsFromJcodeHistory(history) {
  const turns = [];
  let pendingUser;
  for (const row of history || []) {
    if (row.role === 'user') {
      pendingUser = String(row.content ?? '');
    } else if (row.role === 'assistant' && String(row.content ?? '').length > 0) {
      turns.push({
        id: randomUUID(),
        message: { text: pendingUser ?? '', origin: { kind: 'user' } },
        responseParts: [{ kind: 'markdown', id: randomUUID(), content: String(row.content) }],
        usage: undefined,
        state: 'complete',
      });
      pendingUser = undefined;
    }
  }
  return turns;
}

// The native Agent Host runs outside the extension host. Credentials and custom
// profiles are fetched on demand from Crystal's local SecretStorage IPC bridge,
// with process.env.VILAO_API_KEY retained strictly as an offline/CLI fallback.
// Workspace tools reuse Jcode's verified hostTools/files/runtime, Brain MCP, and
// M9 snapshots directly so Native Agents and Classic Chat share one engine.
function createProvider({
  Emitter,
  observableValue,
  resolveAgentChatContext,
  userDataPath,
  URI,
  isFolderTrusted,
  createEditTracker,
}) {
  const id = 'jcode';
  const defaultModel = 'deepseek-v4.1-flash';
  const defaultBase = 'https://api.vilao.ai/v1';
  const fallbackEntry = [{ provider: id, id: defaultModel, name: defaultModel, supportsVision: false }];
  const models = observableValue('Crystal Jcode models', fallbackEntry);
  const progress = new Emitter();
  const makeOptionalEmitter = () => {
    const e = new Emitter();
    if (typeof e?.event === 'function') return e;
    return { event: () => ({ dispose() {} }), fire() {}, dispose: () => e?.dispose?.() };
  };
  const discoveredEmitter = makeOptionalEmitter();
  const chatDataEmitter = makeOptionalEmitter();
  const noEvents = makeOptionalEmitter();
  const sessions = new Map();
  const pendingApprovals = new Map();
  const modelCatalog = new Map([[defaultModel, { id: defaultModel, name: defaultModel, supportsVision: false, pricing: undefined }]]);
  const root = path.join(userDataPath, 'crystal-agents-jcode');
  const sessionsDir = path.join(root, 'sessions');
  const workspaces = createWorkspaceManager({ userDataPath, isFolderTrusted, createEditTracker });
  let knownSessionsFilter;
  let discoveryPromise;

  const owner = (chat, context) => resolveAgentChatContext(context, chat).owner.get();
  const record = (chat, context) => sessions.get(owner(chat, context).toString());
  const emit = (chat, action) => progress.fire({ kind: 'action', resource: chat, action });
  const sessionFile = (uid) => path.join(sessionsDir, uid + '.json');

  const metadata = (entry) => ({
    session: entry.session,
    chat: entry.chat,
    startTime: entry.startTime,
    modifiedTime: entry.modifiedTime,
    workingDirectory: entry.directory,
    workingDirectories: entry.directory ? [entry.directory] : undefined,
    project: entry.project,
    summary: entry.summary,
    model: entry.selectedModel ? { id: entry.selectedModel } : undefined,
  });

  function persistEntry(entry, redactKey) {
    if (!entry?.uid) return;
    const raw = {
      version: 1,
      uid: entry.uid,
      engineId: entry.engineId,
      sessionUri: entry.session?.toString?.() ?? String(entry.session || ''),
      chatUri: entry.chat?.toString?.() ?? String(entry.chat || ''),
      selectedModel: entry.selectedModel || defaultModel,
      approvalMode: entry.approvalMode || 'ask',
      directoryPath: entry.directory?.fsPath || undefined,
      project: entry.project
        ? {
            uri: entry.project.uri?.toString?.() ?? String(entry.project.uri || ''),
            displayName: entry.project.displayName,
          }
        : undefined,
      startTime: entry.startTime,
      modifiedTime: entry.modifiedTime,
      summary: entry.summary,
      turns: entry.turns.slice(-100),
    };
    try {
      atomicWriteJson(sessionFile(entry.uid), redactSecrets(raw, redactKey));
    } catch {}
  }

  function loadPersistedByUid(uid) {
    if (!uid || !/^[\w-]{1,128}$/.test(uid)) return null;
    try {
      const file = sessionFile(uid);
      if (!fs.existsSync(file)) return null;
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!parsed || typeof parsed !== 'object' || parsed.uid !== uid) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function listPersisted() {
    if (!fs.existsSync(sessionsDir)) return [];
    const items = [];
    for (const name of fs.readdirSync(sessionsDir)) {
      if (!name.endsWith('.json')) continue;
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(sessionsDir, name), 'utf8'));
        if (parsed && typeof parsed.uid === 'string') items.push(parsed);
      } catch {}
    }
    return items.sort((a, b) => (b.modifiedTime || 0) - (a.modifiedTime || 0));
  }

  function findPersistedForChat(chat, session, providerData) {
    const backing = decodeBacking(providerData);
    if (backing?.uid) {
      const exact = loadPersistedByUid(backing.uid);
      if (exact) return exact;
    }
    const chatStr = chat?.toString?.();
    const sessionStr = session?.toString?.();
    const all = listPersisted();
    if (backing?.sdkSessionId) {
      const byEngine = all.find((p) => p.engineId === backing.sdkSessionId || p.uid === backing.sdkSessionId);
      if (byEngine) return byEngine;
    }
    return (
      all.find((p) => chatStr && p.chatUri === chatStr) ||
      all.find((p) => sessionStr && p.sessionUri === sessionStr) ||
      null
    );
  }

  function hydrateEntry(persisted, session, chat) {
    const directory = persisted.directoryPath ? makeFileUri(URI, persisted.directoryPath) : undefined;
    const project =
      persisted.project?.uri && persisted.project?.displayName
        ? { uri: parseUri(URI, persisted.project.uri), displayName: persisted.project.displayName }
        : undefined;
    const entry = {
      session,
      chat,
      directory,
      project,
      selectedModel: persisted.selectedModel || defaultModel,
      approvalMode: persisted.approvalMode === 'session' ? 'session' : 'ask',
      startTime: Number.isFinite(persisted.startTime) ? persisted.startTime : Date.now(),
      modifiedTime: Number.isFinite(persisted.modifiedTime) ? persisted.modifiedTime : Date.now(),
      uid: persisted.uid,
      engineId: persisted.engineId,
      engineRoute: undefined,
      summary: persisted.summary,
      turns: Array.isArray(persisted.turns) ? persisted.turns : [],
    };
    return entry;
  }

  async function refreshModels() {
    const res = await queryBridge(userDataPath, 'catalog');
    if (!Array.isArray(res?.models) || !res.models.length) return;
    modelCatalog.clear();
    const list = res.models.map((m) => {
      const vision = typeof m.supportsVision === 'boolean' ? m.supportsVision : supportsVision(m.id);
      modelCatalog.set(m.id, {
        id: m.id,
        name: m.name,
        supportsVision: vision,
        pricing: Array.isArray(m.pricing) && m.pricing.length === 2 ? m.pricing : undefined,
      });
      return { provider: id, id: m.id, name: m.name, supportsVision: vision };
    });
    if (typeof models?.set === 'function') models.set(list, undefined);
  }

  async function resolveRoute(selectedId) {
    const bridged = await queryBridge(userDataPath, 'resolve', { modelId: selectedId });
    if (
      bridged &&
      typeof bridged.base === 'string' &&
      typeof bridged.model === 'string' &&
      /^[!-~]{6,4096}$/.test(bridged.key || '')
    ) {
      return {
        profile: { base: bridged.base },
        model: bridged.model,
        key: bridged.key,
        supportsVision:
          typeof bridged.supportsVision === 'boolean'
            ? bridged.supportsVision
            : supportsVision(bridged.model),
        pricing: Array.isArray(bridged.pricing) && bridged.pricing.length === 2 ? bridged.pricing : undefined,
      };
    }
    const key = process.env.VILAO_API_KEY;
    if (/^[!-~]{6,4096}$/.test(key || '') && (!selectedId || selectedId === defaultModel)) {
      return {
        profile: { base: defaultBase },
        model: defaultModel,
        key,
        supportsVision: supportsVision(defaultModel),
        pricing: modelCatalog.get(defaultModel)?.pricing,
      };
    }
    throw Error('Configure VILAO_API_KEY or a Custom Provider before using Jcode in Agents.');
  }

  function settlePendingApprovals(entry, approved = false) {
    for (const [reqId, pending] of pendingApprovals) {
      if (!entry || pending.entry === entry) {
        pendingApprovals.delete(reqId);
        pending.resolve(approved);
      }
    }
  }

  async function close(entry) {
    if (!entry) return;
    if (entry.turn) {
      entry.turn.cancelled = true;
      entry.turn.controller?.abort();
    }
    settlePendingApprovals(entry, false);
    const engine = entry.engine;
    entry.engine = undefined;
    await engine?.close();
    entry.workspace?.dispose?.();
    entry.workspace = undefined;
  }

  function buildTools(entry, route) {
    if (!entry.directory) return [];
    const wsHandle = workspaces.bindSession({
      directory: entry.directory,
      chatUri: entry.chat,
      ownerRef: () => entry.session,
      URI,
      getModelId: () => entry.selectedModel || route.model,
    });
    if (!wsHandle) return [];
    entry.workspace = wsHandle;
    const activeTurn = () => entry.turn;
    const isAllowed = () => {
      const t = activeTurn();
      return !!t && !t.cancelled && !t.denied && !t.controller.signal.aborted && wsHandle.binding.isCurrent();
    };
    const refuse = () => {
      const t = activeTurn();
      if (t) t.denied = true;
    };
    const approve = async (action, detail) => {
      const t = activeTurn();
      const ctx = toolContext.getStore();
      if (!t || !isAllowed() || !ctx) return false;
      const meta = toolMeta(ctx.toolName, ctx.input, wsHandle.root);
      const reqId = ctx.callId;
      ctx.needsApproval = true;
      return new Promise((resolve) => {
        const onAbort = () => {
          pendingApprovals.delete(reqId);
          resolve(false);
        };
        const cleanup = (val) => {
          t.controller.signal.removeEventListener('abort', onAbort);
          ctx.signal?.removeEventListener('abort', onAbort);
          if (!val) refuse();
          resolve(val);
        };
        pendingApprovals.set(reqId, { entry, resolve: cleanup });
        t.controller.signal.addEventListener('abort', onAbort, { once: true });
        ctx.signal?.addEventListener('abort', onAbort, { once: true });
        progress.fire({
          kind: 'pending_confirmation',
          chat: entry.chat,
          state: {
            status: 'pending-confirmation',
            toolCallId: reqId,
            toolName: ctx.toolName,
            displayName: meta.displayName,
            invocationMessage: action,
            toolInput: detail,
            confirmationTitle: 'Jcode · ' + action,
          },
          permissionKind: meta.permissionKind,
          ...(entry.approvalMode === 'session' ? {} : { approvalRequirement: 'managed' }),
          ...(meta.permissionPath ? { permissionPath: meta.permissionPath } : {}),
          ...(ctx.toolName === 'powershell' && typeof ctx.input?.command === 'string'
            ? { shellLanguage: 'powershell', shellCommand: ctx.input.command }
            : {}),
        });
      });
    };

    const rawTools = hostTools({
      root: wsHandle.root,
      storage: wsHandle.storage,
      valid: isAllowed,
      notify: (text) => {
        const t = activeTurn();
        if (t && !t.cancelled) {
          emit(entry.chat, { type: 'chat/activityChanged', activity: String(text).slice(0, 120) });
        }
      },
      denied: refuse,
      signal: () => entry.turn?.controller.signal,
      key: route.key,
      checkpoint: wsHandle.checkpoint,
      brain: (name, args) => wsHandle.brain(name, args, isAllowed),
      dirty: (file) => wsHandle.dirty(file),
      exclude: () => wsHandle.exclude(),
      approve,
    });

    return rawTools.map((tool) => ({
      ...tool,
      async execute(input, sdkCtx) {
        const t = activeTurn();
        if (!t || t.cancelled || t.controller.signal.aborted) {
          return { output: '', error: 'Cancelled.' };
        }
        const callId = sdkCtx?.callId || randomUUID();
        if (t.executedCalls.has(callId)) {
          return { output: '', error: 'Duplicate tool call blocked.' };
        }
        t.executedCalls.add(callId);
        await wsHandle.refreshInfo(false);
        if (!wsHandle.binding.isCurrent() || !wsHandle.isTrusted()) {
          return { output: '', error: 'Workspace is untrusted or changed.' };
        }
        t.flushMarkdown(true);
        const meta = toolMeta(tool.name, input, wsHandle.root);
        const ctx = {
          turnId: t.id,
          callId,
          toolName: tool.name,
          input,
          signal: sdkCtx?.signal,
          needsApproval: false,
          fileEdits: [],
        };
        t.startedTools.add(callId);
        t.toolRecords.set(callId, { toolCallId: callId, toolName: tool.name, displayName: meta.displayName, input });
        emit(entry.chat, {
          type: 'chat/toolCallStart',
          turnId: t.id,
          toolCallId: callId,
          toolName: tool.name,
          displayName: meta.displayName,
          intention: typeof input?.path === 'string' ? input.path : typeof input?.command === 'string' ? input.command : undefined,
        });
        const result = await toolContext.run(ctx, () => tool.execute(input, sdkCtx));
        const outputText = typeof result === 'string' ? result : String(result?.output || '');
        const errorText = typeof result === 'object' && result?.error ? String(result.error) : undefined;
        const ok = !errorText;
        const wasDenied = !!errorText && /denied/i.test(errorText);
        if (!ctx.needsApproval) {
          emit(entry.chat, {
            type: 'chat/toolCallReady',
            turnId: t.id,
            toolCallId: callId,
            invocationMessage: meta.displayName,
            toolInput: JSON.stringify(input).slice(0, 1000),
            confirmed: 'not-needed',
          });
        }
        const content = [];
        if (outputText) {
          content.push({ type: 'text', text: outputText.slice(0, 16000) });
        }
        for (const fe of ctx.fileEdits) content.push(fe);
        const past = pastTense(tool.name, input, ok, wasDenied);
        const toolResult = {
          success: ok,
          pastTenseMessage: past,
          ...(content.length ? { content } : {}),
          ...(errorText ? { error: { message: errorText, ...(wasDenied ? { code: 'denied' } : {}) } } : {}),
        };
        emit(entry.chat, {
          type: 'chat/toolCallComplete',
          turnId: t.id,
          toolCallId: callId,
          result: toolResult,
        });
        t.responseParts.push({
          kind: 'toolCall',
          toolCall: {
            toolCallId: callId,
            toolName: tool.name,
            displayName: meta.displayName,
            status: 'completed',
            confirmed: ctx.needsApproval ? 'user-action' : 'not-needed',
            invocationMessage: meta.displayName,
            ...toolResult,
          },
        });
        t.toolCount++;
        t.resetSegment();
        return result;
      },
    }));
  }

  void refreshModels().catch(() => {});

  const chats = {
    async createChat(chat, context, options) {
      const session = owner(chat, context);
      const key = session.toString();
      const existing = sessions.get(key);
      if (existing && existing.chat.toString() !== chat.toString()) {
        throw Error('Jcode supports one chat per session.');
      }
      const directory = options?.workingDirectories?.[0];
      if (directory && (directory.scheme !== 'file' || directory.authority)) {
        throw Error('Choose a local folder.');
      }
      await refreshModels().catch(() => {});
      let entry = existing;
      if (!entry) {
        const now = Date.now();
        const selectedModel =
          options?.model?.id && modelCatalog.has(options.model.id) ? options.model.id : defaultModel;
        const approvalMode = options?.config?.[APPROVAL_MODE_KEY] === 'session' ? 'session' : 'ask';
        entry = {
          session,
          chat,
          directory,
          project: options?.project,
          selectedModel,
          approvalMode,
          startTime: now,
          modifiedTime: now,
          uid: randomUUID(),
          turns: [],
        };
        sessions.set(key, entry);
      }
      return {
        project: entry.project,
        resolvedWorkingDirectory: directory,
        providerData: encodeBacking(entry),
      };
    },
    async sendMessage(chat, prompt, _directories, attachments, turnId, _client, clientType, context) {
      const entry = record(chat, context ?? (typeof clientType === 'string' ? undefined : clientType));
      if (
        !entry ||
        entry.turn ||
        !turnId ||
        typeof prompt !== 'string' ||
        !prompt.trim() ||
        prompt.length > 24000 ||
        secret.test(prompt)
      ) {
        throw Error('Jcode could not start this turn.');
      }
      // Validate attachment shape before resolving credentials or spawning Jcode.
      if (attachments?.length) {
        for (const att of attachments) {
          if (!att || typeof att !== 'object' || typeof att.type !== 'string') {
            throw Error('Jcode could not start this turn.');
          }
        }
      }
      const route = await resolveRoute(entry.selectedModel || defaultModel);
      if (prompt.includes(route.key)) throw Error('Jcode could not start this turn.');
      const { images, extraText } = validateAndExtractAttachments(attachments, route.supportsVision, URI);
      const effectivePrompt = extraText.length ? `${prompt}\n\n${extraText.join('\n')}` : prompt;

      const controller = new AbortController();
      const responseParts = [];
      let segPartId;
      let segText = '';
      let segEmittedLen = 0;
      let segPartEmitted = false;
      let segKey;
      let flushTimer;
      let hasMarkdown = false;

      const clearFlushTimer = () => {
        if (flushTimer) {
          clearTimeout(flushTimer);
          flushTimer = undefined;
        }
      };

      const resetSegment = () => {
        clearFlushTimer();
        if (segPartEmitted && segPartId) {
          responseParts.push({ kind: 'markdown', id: segPartId, content: segText });
        }
        segPartId = undefined;
        segText = '';
        segEmittedLen = 0;
        segPartEmitted = false;
        segKey = undefined;
      };

      const flushMarkdown = (force = false) => {
        clearFlushTimer();
        if (!segText) return;
        if (!segPartEmitted) {
          segPartId = segPartId || randomUUID();
          emit(chat, {
            type: 'chat/responsePart',
            turnId,
            part: { kind: 'markdown', id: segPartId, content: segText },
          });
          segPartEmitted = true;
          segEmittedLen = segText.length;
          hasMarkdown = true;
        } else if (segText.length > segEmittedLen) {
          emit(chat, {
            type: 'chat/delta',
            turnId,
            partId: segPartId,
            content: segText.slice(segEmittedLen),
          });
          segEmittedLen = segText.length;
          hasMarkdown = true;
        }
        if (force && !segPartEmitted && segText) {
          hasMarkdown = true;
        }
      };

      const scheduleFlush = () => {
        if (!flushTimer) {
          flushTimer = setTimeout(() => {
            flushTimer = undefined;
            if (active()) flushMarkdown(false);
          }, STREAM_FLUSH_MS);
        }
      };

      const turn = {
        id: turnId,
        cancelled: false,
        denied: false,
        controller,
        executedCalls: new Set(),
        startedTools: new Set(),
        toolRecords: new Map(),
        responseParts,
        toolCount: 0,
        inputTokens: 0,
        outputTokens: 0,
        flushMarkdown,
        resetSegment,
      };
      entry.turn = turn;
      const active = () => entry.turn === turn && !turn.cancelled;
      const started = Date.now();
      try {
        if (entry.directory) {
          if (typeof isFolderTrusted === 'function' && !isFolderTrusted(entry.directory)) {
            throw Error('Trust this folder before running Jcode tools.');
          }
        }
        const desiredRoute = route.profile.base + '|' + route.model;
        if (!entry.engine || entry.engineRoute !== desiredRoute) {
          await entry.engine?.close();
          entry.engine = undefined;
          entry.workspace?.dispose?.();
          entry.workspace = undefined;
          fs.mkdirSync(root, { recursive: true });
          const tools = buildTools(entry, route);
          const home = runtime.stateDirectory(root, entry.uid);
          const engine = await runtime.open({
            home,
            profile: route.profile,
            model: route.model,
            key: route.key,
            id: entry.engineId,
            tools,
            valid: () => (entry.turn ? !entry.turn.cancelled : true),
          });
          if (!active()) {
            await engine.close();
            return;
          }
          entry.engine = engine;
          entry.engineId = engine.id;
          entry.engineRoute = desiredRoute;
          chatDataEmitter.fire({ chat: entry.chat, providerData: encodeBacking(entry) });
        }
        if (entry.workspace) {
          await entry.workspace.checkpoint().catch(() => {});
        }
        let sawUsage = false;
        const status = await entry.engine.send(effectivePrompt, images, (event) => {
          if (!active()) return;
          if (event.type === 'text_delta' || event.type === 'text_replace') {
            const nextKey = event.messageId || '';
            if (segKey !== undefined && nextKey !== segKey && segPartEmitted) {
              resetSegment();
            }
            segKey = nextKey;
            if (event.type === 'text_delta') {
              segText += event.text;
            } else {
              if (segPartEmitted && !event.text.startsWith(segText.slice(0, segEmittedLen))) {
                resetSegment();
                segKey = nextKey;
              }
              segText = event.text;
            }
            scheduleFlush();
          } else if (event.type === 'tool_start') {
            flushMarkdown(true);
            resetSegment();
          } else if (event.type === 'token_usage') {
            sawUsage = true;
            turn.inputTokens += Number(event.input) || 0;
            turn.outputTokens += Number(event.output) || 0;
            const rates = route.pricing;
            const estimatedCostUsd = rates
              ? (turn.inputTokens * rates[0] + turn.outputTokens * rates[1]) / 1e6
              : undefined;
            emit(chat, {
              type: 'chat/usage',
              turnId,
              usage: {
                inputTokens: turn.inputTokens,
                outputTokens: turn.outputTokens,
                model: route.model,
                _meta: {
                  turnTokenTotals: [
                    { model: route.model, inputTokens: turn.inputTokens, outputTokens: turn.outputTokens },
                  ],
                  ...(estimatedCostUsd !== undefined ? { estimatedCostUsd } : {}),
                },
              },
            });
          }
        });
        clearFlushTimer();
        if (!active() || status === 'Cancelled') return;
        flushMarkdown(true);
        resetSegment();
        if (entry.workspace) {
          await entry.workspace.checkpoint().catch(() => {});
        }
        if (status !== 'Complete' && !hasMarkdown && turn.toolCount === 0) {
          throw Error('Jcode did not return a complete response.');
        }
        if (!hasMarkdown && turn.toolCount === 0) {
          throw Error('Jcode did not return a complete response.');
        }
        if (!hasMarkdown && turn.toolCount > 0) {
          const fallbackPart = { kind: 'markdown', id: randomUUID(), content: status || 'Complete' };
          emit(chat, { type: 'chat/responsePart', turnId, part: fallbackPart });
          responseParts.push(fallbackPart);
        }
        const duration = Date.now() - started;
        entry.modifiedTime = Date.now();
        if (!entry.summary) {
          entry.summary = prompt.trim().replace(/\s+/g, ' ').slice(0, 72);
        }
        const usage = sawUsage
          ? {
              inputTokens: turn.inputTokens,
              outputTokens: turn.outputTokens,
              model: route.model,
            }
          : undefined;
        entry.turns.push({
          id: turnId,
          startedAt: new Date(started).toISOString(),
          duration,
          message: { text: prompt, origin: { kind: 'user' } },
          responseParts,
          usage,
          state: 'complete',
        });
        persistEntry(entry, route.key);
        if (turn.toolCount > 0) {
          emit(chat, { type: 'chat/activityChanged', activity: undefined });
        }
        emit(chat, { type: 'chat/turnComplete', turnId, duration });
      } catch (error) {
        clearFlushTimer();
        const wasActive = active();
        if (wasActive && /trust/i.test(String(error?.message || ''))) {
          throw Error(error.message);
        }
        await close(entry);
        if (wasActive) {
          const msg = String(error?.message || error);
          if (/vision|image|4 MB|PNG, JPEG/i.test(msg)) throw Error(msg);
          throw Error(runtime.failure(error));
        }
      } finally {
        clearFlushTimer();
        settlePendingApprovals(entry, false);
        if (entry.turn === turn) entry.turn = undefined;
      }
    },
    async abort(chat, context) {
      const entry = record(chat, context);
      if (!entry?.turn) return;
      entry.turn.cancelled = true;
      entry.turn.controller?.abort();
      settlePendingApprovals(entry, false);
      emit(chat, { type: 'chat/activityChanged', activity: undefined });
      if (entry.engine?.cancel) {
        try {
          await entry.engine.cancel();
          return;
        } catch {}
      }
      await close(entry);
    },
    async releaseChat(chat, context) {
      await close(record(chat, context));
    },
    async disposeChat(chat, context) {
      const key = owner(chat, context).toString();
      const entry = sessions.get(key);
      await close(entry);
      sessions.delete(key);
      if (entry?.uid) {
        safeUnlink(sessionFile(entry.uid));
        const stateDir = runtime.stateDirectory(root, entry.uid);
        if (fs.existsSync(stateDir)) {
          await fs.promises.rm(stateDir, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
        }
      }
    },
    async getMessages(chat, context) {
      const entry = record(chat, context);
      if (entry?.turns?.length) return entry.turns;
      if (entry?.engineId) {
        try {
          const route = await resolveRoute(entry.selectedModel || defaultModel);
          const home = runtime.stateDirectory(root, entry.uid);
          runtime.recoverSnapshot(home, entry.engineId, route.model);
          const engine = await runtime.open({
            home,
            profile: route.profile,
            model: route.model,
            key: route.key,
            id: entry.engineId,
            tools: [],
            valid: () => true,
          });
          try {
            const restored = turnsFromJcodeHistory(engine.history);
            if (restored.length) {
              entry.turns = restored;
              persistEntry(entry, route.key);
            }
          } finally {
            await engine.close();
          }
        } catch {}
      }
      return entry?.turns || [];
    },
    getModel(chat, context) {
      return { id: record(chat, context)?.selectedModel || defaultModel };
    },
    async changeModel(chat, model, context) {
      await refreshModels().catch(() => {});
      if (!model?.id || !modelCatalog.has(model.id)) throw Error('Unknown Jcode model.');
      const entry = record(chat, context);
      if (entry) {
        entry.selectedModel = model.id;
        persistEntry(entry);
        chatDataEmitter.fire({ chat: entry.chat, providerData: encodeBacking(entry) });
      }
    },
    async changeAgent(_chat, agent) {
      if (agent) throw Error('Jcode uses its default agent.');
    },
  };

  return {
    id,
    models,
    chats,
    agentHostCapabilities: { workspaceConversion: false },
    getDescriptor: () => ({
      provider: id,
      displayName: 'Jcode',
      description: 'Crystal Jcode · local coding runtime',
    }),
    refreshModels,
    onDidChatProgress: progress.event,
    onDidDiscoverChats: discoveredEmitter.event,
    onDidMaterializeChat: noEvents.event,
    onDidChangeChatData: chatDataEmitter.event,
    onDidSpawnChat: noEvents.event,
    setKnownSessionsFilter(filter) {
      knownSessionsFilter = filter;
    },
    async startChatDiscovery() {
      if (discoveryPromise) return discoveryPromise;
      discoveryPromise = (async () => {
        const persisted = listPersisted();
        if (!persisted.length) return;
        const candidates = persisted
          .map((p) => {
            const session = parseUri(URI, p.sessionUri || `ahp-session:/${p.uid}`);
            const chat = parseUri(URI, p.chatUri || `ahp-chat:/${p.uid}`);
            const directory = p.directoryPath ? makeFileUri(URI, p.directoryPath) : undefined;
            const project =
              p.project?.uri && p.project?.displayName
                ? { uri: parseUri(URI, p.project.uri), displayName: p.project.displayName }
                : undefined;
            return {
              session,
              chat,
              startTime: p.startTime || Date.now(),
              modifiedTime: p.modifiedTime || Date.now(),
              workingDirectory: directory,
              workingDirectories: directory ? [directory] : undefined,
              project,
              summary: p.summary,
              model: p.selectedModel ? { id: p.selectedModel } : undefined,
              external: false,
            };
          })
          .filter((c) => c.session && c.chat);
        if (!candidates.length) return;
        let known = new Set();
        if (typeof knownSessionsFilter === 'function') {
          try {
            known = await knownSessionsFilter(candidates.map((c) => c.session));
          } catch {}
        }
        const undiscovered = candidates.filter((c) => !known.has(c.session.toString()));
        if (undiscovered.length) discoveredEmitter.fire(undiscovered);
      })();
      return discoveryPromise;
    },
    async getChatMetadata(chat, context, providerData) {
      const entry = record(chat, context);
      if (entry) return metadata(entry);
      const session = owner(chat, context);
      const persisted = findPersistedForChat(chat, session, providerData);
      if (!persisted) return undefined;
      return metadata(hydrateEntry(persisted, session, chat));
    },
    async listChatsToMigrate() {
      return [];
    },
    async materializeChat(chat, context, data) {
      const session = owner(chat, context);
      const key = session.toString();
      if (sessions.has(key)) return;
      const persisted = findPersistedForChat(chat, session, data);
      if (!persisted) {
        throw Error('This Jcode session could not be restored.');
      }
      const entry = hydrateEntry(persisted, session, chat);
      sessions.set(key, entry);
      if (!entry.turns.length && entry.engineId) {
        try {
          const route = await resolveRoute(entry.selectedModel || defaultModel);
          runtime.recoverSnapshot(runtime.stateDirectory(root, entry.uid), entry.engineId, route.model);
        } catch {}
      }
      return { providerData: encodeBacking(entry) };
    },
    async resolveChatConfig(params) {
      return {
        schema: {
          type: 'object',
          properties: {
            [APPROVAL_MODE_KEY]: {
              type: 'string',
              title: 'Tool Approval',
              description: 'Choose whether Jcode asks before every tool action or allows session grants.',
              enum: ['ask', 'session'],
              enumLabels: ['Ask Every Time', 'Allow Session Grants'],
              default: 'ask',
              chatMutable: true,
            },
          },
        },
        values: {
          [APPROVAL_MODE_KEY]: params?.config?.[APPROVAL_MODE_KEY] === 'session' ? 'session' : 'ask',
        },
      };
    },
    getInheritedChatConfig(config) {
      return {
        [APPROVAL_MODE_KEY]: config?.[APPROVAL_MODE_KEY] === 'session' ? 'session' : 'ask',
      };
    },
    async chatConfigCompletions() {
      return { items: [] };
    },
    async getChatCustomizations() {
      return [];
    },
    getProtectedResources() {
      return [];
    },
    async authenticate() {
      return false;
    },
    async setWorkingDirectory() {
      throw Error('Create a new Jcode session to change its folder.');
    },
    respondToUserInputRequest() {},
    respondToPermissionRequest(requestId, approved) {
      const pending = pendingApprovals.get(requestId);
      if (!pending) return;
      pendingApprovals.delete(requestId);
      pending.resolve(Boolean(approved));
    },
    // The host assigns its tool catalog to this handle. Do not forward it
    // into the managed runtime without a separate project approval bridge.
    getOrCreateActiveClient(_chat, _context, client) {
      return { ...client, tools: [], customizations: [] };
    },
    removeActiveClient() {},
    onClientToolCallComplete() {},
    async shutdown() {
      await Promise.all([...sessions.values()].map(close));
      workspaces.shutdown();
    },
    dispose() {
      settlePendingApprovals(undefined, false);
      workspaces.shutdown();
      progress.dispose();
      discoveredEmitter.dispose();
      chatDataEmitter.dispose();
      noEvents.dispose();
    },
  };
}

module.exports = { createProvider };
