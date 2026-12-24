module.exports = async ({ page, L, path }) => {
  const { f } = await require('../m3-live.cjs').get(page, 'claude');
  const t = await f.locator('body').innerText();
  return {
    calls: t
      .split('\n')
      .filter(
        (x) =>
          x.length < 140 &&
          /firmware|compiler_diagnostics|installed_libraries|broken_|Servo|arduino:avr|success|compile|MCP|Approve|Yes/.test(
            x,
          ),
      )
      .map((x) => x.replace(/[a-z]:\\[^\n]*/gi, '[path]'))
      .slice(-15),
    panel: (await L('.part.panel').innerText()).slice(-175),
    dialog: (await L('.monaco-dialog-box:visible').allInnerTexts()).map((x) => x.slice(0, 120)),
  };
};
