'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { AsyncLocalStorage } = require('node:async_hooks');
const scope = require('../brain/scope.cjs');
const { Client } = require('../brain/client.cjs');
const { log: logBrainEvent } = require('../brain/integration.cjs');
const { History, directory: snapshotDirectory } = require('../snapshot-store.cjs');
const { totals } = require('../snapshot-lines.cjs');
const { captureProject } = require('./project.cjs');
const { queryBridge } = require('./agents-bridge.cjs');

const toolContext = new AsyncLocalStorage();

function foundationStorageDir(userDataPath) {
  return path.join(userDataPath, 'User', 'globalStorage', 'crystal.crystal-foundation');
}

function normalizeForCompare(p) {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function ensureOutside(root, candidate) {
  const rel = path.relative(root, candidate);
  if (!rel.startsWith('..' + path.sep) && !path.isAbsolute(rel)) {
    throw Error('Storage must be outside the project.');
  }
}

function createWorkspaceManager({ userDataPath, isFolderTrusted, createEditTracker }) {
  const workspaces = new Map();
  const globalStorage = foundationStorageDir(userDataPath);

  function getWorkspace(rawPath) {
    if (!rawPath || typeof rawPath !== 'string' || !path.isAbsolute(rawPath)) return null;
    const canonicalRoot = scope.canonical(rawPath);
    const key = normalizeForCompare(canonicalRoot);
    let ws = workspaces.get(key);
    if (!ws) {
      const storageKey = scope.hash(canonicalRoot).slice(0, 16);
      const storage = path.join(globalStorage, 'aj', storageKey);
      ensureOutside(canonicalRoot, storage);
      fs.mkdirSync(storage, { recursive: true });
      ws = {
        key,
        root: canonicalRoot,
        storage,
        storageKey,
        brainClient: undefined,
        brainExcludeKey: undefined,
        brainDirty: true,
        history: undefined,
        historyExcludeKey: undefined,
        historyQueue: Promise.resolve(),
        refs: 0,
        workspaceInfo: { active: false, trusted: false, dirtyFiles: [], exclude: [] },
      };
      workspaces.set(key, ws);
    }
    return ws;
  }

  // Serialize refreshes. Never treat a cached successful reply as a new authorization.
  function refreshWorkspaceInfo(ws) {
    const refresh = async () => {
      const info = await queryBridge(userDataPath, 'workspace', { root: ws.root });
      if (
        !ws.refs ||
        !info?.active ||
        info.trusted !== true ||
        !Array.isArray(info.exclude) ||
        !info.exclude.every((x) => typeof x === 'string') ||
        !Array.isArray(info.dirtyFiles) ||
        !info.dirtyFiles.every((x) => typeof x === 'string' && path.isAbsolute(x))
      ) {
        ws.workspaceInfo = { active: false, trusted: false, dirtyFiles: [], exclude: [] };
        throw Error('Trusted workspace state unavailable. Open exactly one editor for this folder.');
      }
      ws.workspaceInfo = info;
      return info;
    };
    ws.refresh = (ws.refresh || Promise.resolve()).then(refresh, refresh);
    return ws.refresh;
  }

  function isTrusted(ws, dirUri) {
    return (
      !!ws.refs &&
      ws.workspaceInfo.active &&
      ws.workspaceInfo.trusted === true &&
      isFolderTrusted?.(dirUri || ws.root) === true
    );
  }

  function target(ws) {
    return { root: ws.root, windowId: ws.workspaceInfo.windowId, exclude: excludeFor(ws) };
  }

  function excludeFor(ws) {
    return Array.isArray(ws.workspaceInfo.exclude) ? ws.workspaceInfo.exclude : [];
  }

  function isDirty(ws, file) {
    const target = normalizeForCompare(file);
    return ws.workspaceInfo.dirtyFiles.some((f) => normalizeForCompare(f) === target);
  }

  function ensureHistory(ws) {
    const excl = excludeFor(ws);
    const exclKey = JSON.stringify(excl);
    if (!ws.history || ws.historyExcludeKey !== exclKey) {
      ws.history?.close();
      ws.history = new History({
        root: ws.root,
        storage: path.join(ws.storage, 's'),
        exclude: excl,
      });
      ws.historyExcludeKey = exclKey;
    }
    return ws.history;
  }

  function serializeHistory(ws, fn) {
    const next = ws.historyQueue.then(fn, fn);
    ws.historyQueue = next.then(
      () => {},
      () => {},
    );
    return next;
  }

  function ensureBrain(ws) {
    const excl = excludeFor(ws);
    const exclKey = JSON.stringify(excl);
    if (!ws.brainClient || ws.brainClient.closed || ws.brainExcludeKey !== exclKey) {
      ws.brainClient?.dispose();
      fs.mkdirSync(globalStorage, { recursive: true });
      ws.brainClient = new Client({
        root: ws.root,
        storage: globalStorage,
        trusted: true,
        exclude: excl,
      });
      ws.brainExcludeKey = exclKey;
      ws.brainDirty = true;
    }
    return ws.brainClient;
  }

  async function queryBrain(ws, name, args, checkAllowed) {
    await refreshWorkspaceInfo(ws, true);
    if (!checkAllowed()) throw Error('Workspace unavailable or untrusted');
    const bridged = await queryBridge(userDataPath, 'brain', { ...target(ws), name, args }, 12000);
    if (bridged && bridged.result !== undefined) {
      if (!checkAllowed()) throw Error('Workspace unavailable or untrusted');
      return bridged.result;
    }
    if (bridged?.handled !== false || !checkAllowed()) throw Error('Brain unavailable');
    const start = performance.now();
    const client = ensureBrain(ws);
    if (ws.brainDirty) {
      await client.call('scan', {});
      ws.brainDirty = false;
    }
    if (!checkAllowed()) throw Error('Workspace unavailable or untrusted');
    const result = await client.call('query', { name, params: args });
    if (!checkAllowed()) throw Error('Workspace unavailable or untrusted');
    const ok = Array.isArray(result?.items) && result.items.length > 0;
    try {
      fs.mkdirSync(globalStorage, { recursive: true });
      logBrainEvent(globalStorage, {
        agent: 'jcode',
        mode: 'mcp',
        at: Date.now(),
        scope: result?.scope,
        status: ok ? 'retrieved' : 'empty',
        count: result?.items?.length ?? 0,
        bytes: Buffer.byteLength(JSON.stringify(result ?? {})),
        elapsedMs: Math.round((performance.now() - start) * 100) / 100,
      });
    } catch {}
    return result;
  }

  function makeFallbackFileEdit(ws, row) {
    const full = path.join(ws.root, row.file);
    const fileUri = 'file:///' + full.replaceAll('\\', '/').replace(/^\/+/, '');
    const counts = totals([row]);
    const edit = { type: 'fileEdit' };
    if (row.old !== null) {
      edit.before = { uri: fileUri, content: { uri: fileUri } };
    }
    if (row.current !== null && row.current !== snapshotDirectory) {
      edit.after = { uri: fileUri, content: { uri: fileUri } };
    }
    if (counts) {
      edit.diff = { added: counts.plus, removed: counts.minus };
    }
    return edit;
  }

  function bindSession({ directory, chatUri, ownerRef, URI, getModelId }) {
    if (!directory || directory.scheme !== 'file' || directory.authority) return null;
    let ws;
    try {
      ws = getWorkspace(directory.fsPath);
    } catch {
      return null;
    }
    if (!ws) return null;
    const binding = captureProject(() => directory.fsPath);
    if (!binding) return null;

    ws.refs++;
    let disposed = false;
    let windowId;
    const refresh = async () => {
      const info = await refreshWorkspaceInfo(ws);
      windowId ||= info.windowId;
      if (disposed || windowId !== info.windowId || !binding.isCurrent() || !isTrusted(ws, directory))
        throw Error('Trusted workspace changed. Reopen this session.');
      return info;
    };
    let editTracker;
    if (typeof createEditTracker === 'function' && URI && ownerRef) {
      try {
        editTracker = createEditTracker(
          { storage: URI.file(ws.storage), chat: typeof chatUri === 'string' ? URI.parse(chatUri) : chatUri },
          () => {
            const owner = ownerRef();
            return typeof owner === 'string' ? owner : owner.toString();
          },
        );
      } catch {
        editTracker = undefined;
      }
    }

    const checkpoint = async () => {
      await refresh();
      const bridged = await queryBridge(userDataPath, 'snapshotScan', target(ws), 8000);
      if (bridged?.handled) return;
      if (bridged?.handled !== false) throw Error('Snapshot unavailable');
      await serializeHistory(ws, () => {
        ensureHistory(ws).scan();
      });
    };

    checkpoint.commit = async (rows, check) => {
      await refresh();
      const ctx = toolContext.getStore();
      const tracked = [];
      for (const row of rows) {
        if (row.current === snapshotDirectory) continue;
        const full = path.join(ws.root, row.file);
        if (editTracker) {
          try {
            await editTracker.trackEditStart(full, undefined, ctx?.input);
            tracked.push({ row, full });
          } catch {}
        } else {
          tracked.push({ row, full });
        }
      }

      let batch;
      try {
        if (!check()) throw Error('Stale snapshot');
        const bridged = await queryBridge(userDataPath, 'snapshotCommit', { ...target(ws), rows }, 12000);
        if (bridged?.handled && bridged.batch) {
          batch = bridged.batch;
        } else {
          if (bridged?.handled !== false || !check()) throw Error('Snapshot unavailable');
          await refresh();
          batch = await serializeHistory(ws, () => {
            const history = ensureHistory(ws);
            const baseline = history.scan();
            if (!baseline || !check()) throw Error('Stale snapshot');
            const dirty = ws.workspaceInfo.dirtyFiles.map((f) => f.toLowerCase());
            const id = history.apply({ key: baseline.key, rows, dirty });
            history.scan();
            return id;
          });
        }
        ws.brainDirty = true;
      } catch (err) {
        // Complete/release pending tracker entries on failure so nothing leaks.
        if (editTracker) {
          for (const item of tracked) {
            try {
              await editTracker.completeEdit(item.full, ctx?.input);
              await editTracker.takeCompletedEdit(
                ctx?.turnId || 'unknown',
                ctx?.callId || 'unknown',
                item.full,
                ctx?.toolName || 'edit_file',
                ctx?.input,
                getModelId?.(),
                false,
              );
            } catch {}
          }
        }
        throw err;
      }

      for (const item of tracked) {
        let content;
        if (editTracker) {
          try {
            await editTracker.completeEdit(item.full, ctx?.input);
            content = await editTracker.takeCompletedEdit(
              ctx?.turnId || 'unknown',
              ctx?.callId || 'unknown',
              item.full,
              ctx?.toolName || 'edit_file',
              ctx?.input,
              getModelId?.(),
              false,
            );
            // Normalize deletion entries so diff editors never try to open a missing modified file.
            if (content && item.row.current === null) {
              content = { ...content, after: undefined };
            }
          } catch {}
        }
        if (!content) {
          content = makeFallbackFileEdit(ws, item.row);
        }
        ctx?.fileEdits?.push(content);
      }

      return batch;
    };

    return {
      ws,
      root: ws.root,
      storage: ws.storage,
      binding,
      refreshInfo: refresh,
      isTrusted: () => !disposed && windowId === ws.workspaceInfo.windowId && isTrusted(ws, directory),
      dirty: (file) => isDirty(ws, file),
      exclude: () => excludeFor(ws),
      brain: (name, args, checkAllowed) => queryBrain(ws, name, args, checkAllowed),
      checkpoint,
      dispose() {
        if (disposed) return;
        disposed = true;
        releaseWorkspace(ws.root, ws);
        editTracker?.dispose?.();
      },
    };
  }

  function releaseWorkspace(rawPath, expected) {
    if (!rawPath) return;
    let key;
    try {
      key = normalizeForCompare(scope.canonical(rawPath));
    } catch {
      key = normalizeForCompare(rawPath);
    }
    const ws = workspaces.get(key);
    if (!ws || (expected && expected !== ws) || --ws.refs > 0) return;
    workspaces.delete(key);
    ws.brainClient?.dispose();
    ws.history?.close();
  }

  function shutdown() {
    for (const ws of workspaces.values()) {
      ws.brainClient?.dispose();
      ws.history?.close();
    }
    workspaces.clear();
  }

  return { bindSession, releaseWorkspace, shutdown, foundationStorage: globalStorage };
}

module.exports = { createWorkspaceManager, toolContext, foundationStorageDir };
