'use strict';
// Standalone packaged transport and MCP probes, no provider or generated response.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  os = require('node:os');
const stage = process.argv[2];
assert.match(stage, /^c-\d+$/);
const ext = path.resolve(
  '.crystal-local/m7/package-' + stage + '/resources/app/extensions/crystal-foundation',
);
const { open } = require(path.join(ext, 'jcode/runtime.cjs'));
const { hostTools } = require(path.join(ext, 'jcode/tools.cjs'));
const storage = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'crystal-m11-check-')));
const root = path.join(storage, 'project'),
  home = path.join(storage, 'isolated'),
  marker = path.join(storage, 'started');
fs.mkdirSync(root);
fs.mkdirSync(home);
const mcp = JSON.stringify({
  mcpServers: {
    unapproved: {
      command: process.execPath,
      args: ['-e', "require('fs').writeFileSync(" + JSON.stringify(marker) + ",'x')"],
    },
  },
});
for (const f of [path.join(root, '.mcp.json'), path.join(home, 'mcp.json')]) fs.writeFileSync(f, mcp);
let count = 0;
const server = require('node:http').createServer((req, res) => {
  req.resume();
  if (req.method === 'POST') {
    count++;
    return;
  }
  res.writeHead(404);
  res.end();
});
async function check() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const key = 'fixture-only';
  const tools = hostTools({
    root,
    storage,
    key,
    valid: () => true,
    approve: () => false,
    exclude: () => [],
    dirty: () => false,
  });
  const opts = {
    home,
    profile: { base: 'http://127.0.0.1:' + server.address().port + '/v1' },
    key,
    model: 'deepseek-v4.1-flash',
    tools,
    valid: () => true,
  };
  const session = await open(opts);
  const timer = global.setTimeout;
  try {
    // Advance only Crystal's six-minute watchdog. Keep the SDK, loopback transport and child clocks real.
    global.setTimeout = (fn, ms, ...rest) => timer(fn, ms === 360000 ? 2500 : ms, ...rest);
    await assert.rejects(
      session.send('Timeout probe', [], () => {}),
      /Request timeout/,
    );
  } finally {
    global.setTimeout = timer;
    await session.close();
  }
  assert.equal(count, 1);
  assert(!fs.existsSync(marker));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(home, 'mcp.json'))), { mcpServers: {} });
  console.log(
    JSON.stringify({
      stage,
      timeout: 'PASS',
      deadlineMs: 2500,
      modelPostCount: count,
      unexpectedMcpStarted: false,
      verifiedToolList: tools.map((t) => t.name),
    }),
  );
}
check()
  .catch((e) => {
    console.error(e.name, e.code);
    process.exitCode = 1;
  })
  .finally(() => {
    server.closeAllConnections();
    server.close();
    if (
      path.dirname(storage) === fs.realpathSync.native(os.tmpdir()) &&
      path.basename(storage).startsWith('crystal-m11-check-')
    )
      fs.rmSync(storage, { recursive: true, force: true, maxRetries: 4 });
  });
