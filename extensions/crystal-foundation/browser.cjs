'use strict';

const openIntegratedBrowser = 'workbench.action.browser.open';

function localPreviewUrl(input) {
  const value = input.trim();
  if (!value || value.length > 2048 || /\s|\\/.test(value)) return;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : 'http://' + value);
    if (!['http:', 'https:'].includes(url.protocol) ||
        !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
        url.username || url.password) return;
    // Reject encoded and alternate host spellings canonicalized by URL.
    const authority = value.replace(/^https?:\/\//i, '').split(/[/?#]/, 1)[0];
    if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(authority)) return;
    return url.href;
  } catch {
    return undefined;
  }
}

function install(context) {
  require('./browser-agents.cjs').install(context);
  const { commands, window, workspace } = require('vscode');
  const open = (url) => commands.executeCommand(openIntegratedBrowser, { url, openToSide: true });
  context.subscriptions.push(
    commands.registerCommand('crystal.workspace.browser', () => open()),
    commands.registerCommand('crystal.workspace.localPreview', async () => {
      if (workspace.workspaceFolders?.length && !workspace.isTrusted) {
        return window.showInformationMessage('Trust the project before opening its local preview.');
      }
      const input = await window.showInputBox({
        title: 'Open local preview beside the editor',
        prompt: 'Enter the address shown by your running development server',
        placeHolder: 'http://localhost:3000',
        validateInput: (value) => localPreviewUrl(value) ? undefined : 'Enter an HTTP or HTTPS loopback address.',
      });
      if (input === undefined) return;
      const url = localPreviewUrl(input);
      if (url) await open(url);
    }),
  );
}

module.exports = { install, localPreviewUrl };
