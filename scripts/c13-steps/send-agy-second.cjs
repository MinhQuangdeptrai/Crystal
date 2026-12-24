module.exports = async ({ app, page, L, root, base, assert, fs, path }) => {
  const vendor = 'antigravity';
  assert.ok(!fs.existsSync(path.join(base, vendor + '-second.reserved')), 'Turn already reserved');
  const { get, state, clean } = require('../m3-live.cjs');
  const { f, box } = await get(page, vendor);
  const s = await state(page, vendor);
  assert.ok(!s.busy && !s.draft && !s.pending && !(await L('.monaco-dialog-box:visible').count()));
  assert.ok(!/sign in to|log in to|previous session|before you get started/i.test(s.text));
  // The closed history drawer remains mounted to the left of the viewport.
  assert.ok(
    await f.locator('[role=dialog]:visible').evaluateAll((nodes) =>
      nodes.every((el) => {
        const r = el.getBoundingClientRect();
        return r.right <= 0 || r.left >= innerWidth || r.bottom <= 0 || r.top >= innerHeight;
      }),
    ),
  );
  await box.click({ trial: true });
  const file = path.join(root, 'Probe/Probe.ino');
  const token = fs.readFileSync(file, 'utf8').match(/broken_[a-f0-9]+/)[0];
  assert.ok((await L('.part.panel').innerText()).includes(token));
  const text =
    'In the disposable SketchLab project, use your MCP tool discovery/search for the project-scoped crystal_brain server. Look up the exact names mcp_crystal_brain_firmware_configuration, mcp_crystal_brain_installed_libraries, mcp_crystal_brain_compiler_diagnostics and mcp_crystal_brain_compile_firmware (or their equivalent registered names). Do not infer availability from the global server list alone. Call the first three tools. Read Probe/Probe.ino. Report the exact failed symbol, board FQBN, first installed library and version. Fix only that file by replacing the undefined call with pinMode(13, OUTPUT); and add the comment // antigravity c13. Save, then call crystal_brain compile_firmware once and report actual success or failure. If a required tool is unavailable stop and identify it. No shell, uploads, serial, unrelated files or other tools except discovery, sketch read/edit and the requested MCP calls. Respect all approvals.';
  await box.focus();
  await page.keyboard.insertText(text);
  const button = f.getByRole('button', { name: 'Send message', exact: true });
  await button.focus();
  assert.ok(clean(await box.innerText()) === text && (await button.isEnabled()));
  const receipt = { vendor, at: Date.now(), token, pid: app.process().pid };
  fs.writeFileSync(path.join(base, vendor + '-second.reserved'), JSON.stringify(receipt), { flag: 'wx' });
  await button.press('Space');
  return receipt;
};
