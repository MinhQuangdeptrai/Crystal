'use strict';
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const indexing = 'Indexing in progress. Retry when Crystal Brain is ready.';
class Client {
  constructor(options) {
    this.pending = new Map();
    this.next = 0;
    this.generation = 0;
    this.worker = new Worker(path.join(__dirname, 'worker.cjs'), {
      workerData: options,
      resourceLimits: { maxOldGenerationSizeMb: 256 },
    });
    this.worker.on('message', ({ id, error, result }) => {
      const task = this.pending.get(id);
      this.pending.delete(id);
      if (!task) return;
      if (task.read && task.generation !== this.generation) task.reject(Error(indexing));
      else if (error) task.reject(Error(error));
      else task.resolve(result);
    });
    this.worker.on('error', (e) => {
      console.warn('Brain worker failed', e.code || e.name);
      this.fail();
    });
    this.worker.on('exit', () => this.fail());
  }
  fail() {
    this.closed = true;
    for (const task of this.pending.values()) task.reject(Error('Brain worker stopped'));
    this.pending.clear();
  }
  call(op, args = {}) {
    const read = op === 'query' || op === 'deliver';
    if (read && [...this.pending.values()].some((p) => p.mutation)) return Promise.reject(Error(indexing));
    if (this.closed || this.pending.size >= 32) return Promise.reject(Error('Brain offline or busy'));
    const id = ++this.next;
    const mutation = ['scan', 'write', 'clear'].includes(op);
    if (mutation) this.generation++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, read, mutation, generation: this.generation });
      try {
        this.worker.postMessage({ id, op, args });
      } catch (e) {
        this.pending.delete(id);
        reject(e);
      }
    });
  }
  dispose() {
    this.fail();
    return this.worker.terminate();
  }
}
module.exports = { Client, indexing };
