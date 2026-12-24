module.exports = async ({ page }) => {
  for (const f of page.frames()) {
    if (
      !(await f.locator('[aria-label="Message input"]:visible').count()) ||
      (await f.locator('[aria-label="Session history"]').count())
    )
      continue;
    return {
      labels: await f
        .locator('button:visible')
        .evaluateAll((xs) =>
          xs
            .filter((x) =>
              /New Conversation|Continue|Send message/.test(
                x.title + ' ' + x.getAttribute('aria-label') + ' ' + x.innerText,
              ),
            )
            .map((x) => [
              x.title,
              x.getAttribute('aria-label'),
              x.innerText.slice(0, 30),
              x.innerText === 'Continue' ? x.parentElement.parentElement.innerText.slice(-320) : '',
            ]),
        ),
      text: (await f.locator('body').innerText())
        .split('\n')
        .filter((l) =>
          /sign in|MCP|welcome|allow|terms|trust|tutorial|continue|policy|privacy|review-driven/i.test(l),
        )
        .slice(-6)
        .map((l) => l.slice(0, 100)),
    };
  }
};
