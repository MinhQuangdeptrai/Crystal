const vscode = require('vscode');

function extensionStatus(id) {
  const extension = vscode.extensions.getExtension(id);
  return extension ? { installed: true, active: extension.isActive } : { installed: false };
}

let custom;
function activate(context) {
  const output = vscode.window.createOutputChannel('Crystal Diagnostics');
  const command = vscode.commands.registerCommand('crystal.diagnostics', () => {
    const state = {
      app: vscode.env.appName,
      version: vscode.version,
      uriScheme: vscode.env.uriScheme,
      workspace: {
        trusted: vscode.workspace.isTrusted,
        folderCount: vscode.workspace.workspaceFolders?.length ?? 0,
      },
      extensions: {
        git: extensionStatus('vscode.git'),
        debugger: extensionStatus('ms-vscode.js-debug'),
        claude: extensionStatus('anthropic.claude-code'),
        antigravity: extensionStatus('google.google-antigravity'),
      },
    };
    output.clear();
    output.appendLine(JSON.stringify(state, null, 2));
    output.show(true);
    return state;
  });
  context.subscriptions.push(output, command);
  const windowId = require('node:crypto').randomUUID();
  const embedded = require('./embedded.cjs').install(context);
  const checkpoint = require('./snapshots.cjs').install(context);
  const inspector = require('./panel.cjs').install(context, windowId, embedded);
  require('./usage.cjs').install(context, windowId);
  custom = require('./jcode/chat.cjs').install(context, inspector, embedded, checkpoint);
  return require('./workspace.cjs').install(context, inspector, checkpoint, custom);
}

module.exports = { activate, deactivate: () => custom?.close() };
