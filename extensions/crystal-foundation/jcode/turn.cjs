'use strict';
const { createHash } = require('node:crypto');

// A different command, a denied call or a parallel success is not a retry.
// Keep only digests of validated command text for the duration of this turn.
class Turn {
  pending = new Map();
  sequence = 0;
  unresolved = false;
  failures = 0;
  begin(name, input) {
    const check =
      name === 'powershell' && typeof input?.command === 'string'
        ? createHash('sha256').update(input.command).digest('hex')
        : undefined;
    return { check, start: ++this.sequence };
  }
  finish(call, result) {
    if (result?.error) {
      this.failures++;
      if (call.check && /^Exit [1-9]\d*\n/.test(result.error)) this.pending.set(call.check, ++this.sequence);
      else this.unresolved = true;
    } else if (
      call.check &&
      call.start > this.pending.get(call.check) &&
      typeof result === 'string' &&
      result.startsWith('Exit 0\n')
    ) {
      this.pending.delete(call.check);
    }
  }
  summary(calls) {
    const errors = calls.filter((c) => c.error).length;
    if (this.unresolved || this.pending.size || errors > this.failures) return 'Completed with tool errors';
    return this.failures ? 'Complete · retry passed' : 'Complete';
  }
}
module.exports = { Turn };
