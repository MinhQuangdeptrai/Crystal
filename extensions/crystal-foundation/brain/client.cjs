'use strict';
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const indexing = 'Indexing in progress. Retry when Crystal Brain is ready.';
class Client {
  constructor(options) {
    this.options = options;
    this.idleMs = Number.isFinite(options?.idleMs) && options.idleMs >= 0 ? options.idleMs : 60000;
    this.pending = new Map();
    this.next = 0;
    this.generation = 0;
    this.closed = false;
    this.worker = null;
    this.idleTimer = null;
    this.resumeKey = undefined;
  }
  clearIdle() {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }
  scheduleIdle() {
    this.clearIdle();
    if (this.closed || !this.worker || this.pending.size > 0 || this.idleMs <= 0) return;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (this.closed || !this.worker || this.pending.size > 0) return;
      const w = this.worker;
      this.worker = null;
      void w.terminate().catch(() => {});
    }, this.idleMs);
    this.idleTimer.unref?.();
  }
  spawn() {
    if (this.worker || this.closed) return this.worker;
    const workerData = this.resumeKey ? { ...this.options, resumeKey: this.resumeKey } : this.options;
    const w = new Worker(path.join(__dirname, 'worker.cjs'), {
      workerData,
      resourceLimits: { maxOldGenerationSizeMb: 256 },
    });
    this.worker = w;
    w.on('message', ({ id, error, result, scopeKey }) => {
      if (this.worker !== w) return;
      if (typeof scopeKey === 'string' && scopeKey) this.resumeKey = scopeKey;
      const task = this.pending.get(id);
      this.pending.delete(id);
      if (task) {
        if (task.read && task.generation !== this.generation) task.reject(Error(indexing));
        else if (error) task.reject(Error(error));
        else task.resolve(result);
      }
      if (this.pending.size === 0) this.scheduleIdle();
    });
    w.on('error', (e) => {
      if (this.worker !== w) return;
      console.warn('Brain worker failed', e.code || e.name);
      this.fail();
    });
    w.on('exit', () => {
      if (this.worker !== w) return;
      this.fail();
    });
    return w;
  }
  fail() {
    this.clearIdle();
    this.closed = true;
    for (const task of this.pending.values()) task.reject(Error('Brain worker stopped'));
    this.pending.clear();
  }
  call(op, args = {}) {
    const read = op === 'query' || op === 'deliver';
    if (read && [...this.pending.values()].some((p) => p.mutation)) return Promise.reject(Error(indexing));
    if (this.closed || this.pending.size >= 32) return Promise.reject(Error('Brain offline or busy'));
    this.clearIdle();
    let w;
    try {
      w = this.spawn();
    } catch (e) {
      return Promise.reject(e);
    }
    if (!w) return Promise.reject(Error('Brain offline or busy'));
    const id = ++this.next;
    const mutation = ['scan', 'write', 'clear'].includes(op);
    if (mutation) this.generation++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, read, mutation, generation: this.generation });
      try {
        w.postMessage({ id, op, args });
      } catch (e) {
        this.pending.delete(id);
        reject(e);
      }
    });
  }
  dispose() {
    const w = this.worker;
    this.worker = null;
    this.fail();
    return w ? w.terminate() : Promise.resolve(0);
  }
}
module.exports = { Client, indexing };
