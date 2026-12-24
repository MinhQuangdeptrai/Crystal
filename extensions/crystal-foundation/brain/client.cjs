'use strict';
const path = require('node:path');
const { Worker } = require('node:worker_threads');
class Client {
  constructor(options) {
    this.pending = new Map();
    this.next = 0;
    this.worker = new Worker(path.join(__dirname, 'worker.cjs'), {
      workerData: options,
      resourceLimits: { maxOldGenerationSizeMb: 256 },
    });
    this.worker.on('message', ({ id, error, result }) => {
      const task = this.pending.get(id);
      this.pending.delete(id);
      if (task) error ? task.reject(Error(error)) : task.resolve(result);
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
    if (this.closed || this.pending.size >= 32) return Promise.reject(Error('Brain offline or busy'));
    const id = ++this.next;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, op, args });
    });
  }
  dispose() {
    this.fail();
    return this.worker.terminate();
  }
}
module.exports = { Client };
