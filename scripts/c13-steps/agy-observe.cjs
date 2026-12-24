module.exports = async ({ page, app, fs, base, root, path, wait, L, cmd, assert }) => {
  const { f } = await require('../m3-live.cjs').get(page, 'antigravity');
  const body = await f.locator('body').innerText();
  const text = body.split('requested MCP calls.').pop().split('New Conversation')[0];
  return {
    events: text
      .split('\n')
      .map((x) => x.trim())
      .filter(
        (x) =>
          /firmware|compiler|sketch|[Pp]robe|Servo|arduino|[Cc]ompil|[Pp]ermission|[Aa]llow|[Aa]ccept|[Rr]eview|[Rr]eject|broken_|MCP|[Ww]aiting|[Ee]rror/.test(
            x,
          ) &&
          x.length < 200 &&
          !/Users|https?:|token|auth|key=/i.test(x),
      )
      .slice(0, 18),
    buttons: await f.locator('button:visible').evaluateAll((a) =>
      a
        .map((x) => x.getAttribute('aria-label') || x.innerText)
        .filter((t) => /^(allow|accept|reject|stop|approve|continue|deny|retry|run|cancel)/i.test(t))
        .map((t) => t.slice(0, 30)),
    ),
  };
};
