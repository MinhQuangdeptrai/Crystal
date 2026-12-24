module.exports = async ({ page, wait, cmd }) => {
  await cmd('Antigravity: New Conversation');
  await wait(1300);
  let result = [];
  for (const f of page.frames()) {
    if (!(await f.locator('[aria-label="Message input"]:visible').count())) continue;
    result.push(
      await f.locator('button:visible').evaluateAll((xs) =>
        xs
          .map((x) => [x.getAttribute('aria-label'), x.title].filter(Boolean).join(' '))
          .filter((s) =>
            /new conversation|send message|login|sign in|continue|trust|new session|accept|dismiss/i.test(s),
          )
          .slice(0, 10),
      ),
    );
  }
  return result;
};
