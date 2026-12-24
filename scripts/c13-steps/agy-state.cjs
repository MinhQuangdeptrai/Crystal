module.exports = async ({ page, L, root, base, fs, path }) => {
  const vendor = 'antigravity',
    s = await require('../m3-live.cjs').state(page, vendor);
  const text = s.text.split('requested MCP calls.').pop();
  const file = fs.readFileSync(path.join(root, 'Probe/Probe.ino'), 'utf8');
  const dialog = await L('.monaco-dialog-box:visible').allInnerTexts();
  const p = path.join(base, vendor + '.reserved');
  const token = fs.existsSync(p) && JSON.parse(fs.readFileSync(p)).token;
  return {
    busy: s.busy,
    pending: s.pending,
    draft: s.draft,
    dialog: dialog.map((d) => d.slice(0, 115)),
    length: text.length,
    failedSymbol: !!token && text.includes(token),
    board: text.includes('arduino:avr:uno'),
    library: text.includes('Servo') && text.includes('1.3.0'),
    tools: [
      ...new Set(
        text.match(/firmware_configuration|compiler_diagnostics|installed_libraries|compile_firmware/gi),
      ),
    ],
    edit: file.includes('// ' + vendor + ' c13'),
    pass: /Verified/.test(await L('.part.panel').innerText()),
    flags: text
      .match(
        /denied|requires approval|unavailable|not found|API Error|rate limit|sign in|expired|approve|permission|allow once|enable|MCP server/gi,
      )
      ?.slice(-8),
  };
};
