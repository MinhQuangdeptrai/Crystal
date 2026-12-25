'use strict';
// Separate disposable host for Windows crash recovery, no inference.
const path = require('node:path'),
  cp = require('node:child_process');
const { open } = require(path.join(process.env.CRYSTAL_EXT, 'jcode/runtime.cjs'));
process.once('message', async (opts) => {
  const session = await open({ ...opts, valid: () => true });
  try {
    await session.send('Transport failure probe', [], () => {});
  } catch (e) {
    process.send({ id: session.id, pids: getPids(), outcome: String(e.message).slice(0, 100) });
  }
  function getPids() {
    const script =
      "$owners=(Get-CimInstance Win32_Process -Filter 'ParentProcessId=" +
      process.pid +
      " AND Name=\x22job.exe\x22').ProcessId; Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -in $owners -and $_.Name -in 'jcode.exe','bridge.exe' } | Select-Object -ExpandProperty ProcessId";
    const pids = cp
      .execFileSync(
        path.join(process.env.SYSTEMROOT, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
        ['-NoProfile', '-Command', script],
        { encoding: 'utf8', windowsHide: true },
      )
      .trim()
      .split(/\s+/)
      .map(Number);
    return pids;
  }
});
