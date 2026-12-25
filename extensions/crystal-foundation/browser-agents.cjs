'use strict';
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { canonical, hash } = require('./brain/scope.cjs');
const { contents, location, replace } = require('./brain/configure.cjs');
const { serve, endpoint } = require('./brain/mcp.cjs');
const { controller, protocol } = require('./browser-tools.cjs');
const vendors = { claude: 'Claude Code', antigravity: 'Antigravity' };
function paths(storage, root, agent) {
  if (!Object.hasOwn(vendors, agent) || canonical(root) !== root) throw Error();
  return {
    file: path.join(storage, 'browser-' + hash(root) + '-' + agent + '.json'),
    settings: location(root, agent === 'claude' ? '.mcp.json' : '.agents/mcp_config.json'),
  };
}
function entry(agent, file) {
  const command = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'nodejs', 'node.exe');
  if (!fs.existsSync(command)) throw Error();
  return { ...(agent === 'claude' ? { type: 'stdio' } : {}), command:canonical(command), args: [canonical(__filename), 'stdio', file] };
}
function configure(storage, root, agent, enable) {
  if(enable) fs.mkdirSync(storage,{recursive:true});
  storage=canonical(storage);
  const { file, settings } = paths(storage, root, agent);
  const prior = contents(file),
    old = contents(settings);
  const config = JSON.parse(old ?? '{}');
  if (!config || Object.getPrototypeOf(config) !== Object.prototype) throw Error();
  const servers = (config.mcpServers ??= {});
  if (Object.getPrototypeOf(servers) !== Object.prototype) throw Error();
  if (enable) {
    if (prior !== null || Object.hasOwn(servers, 'crystal_browser')) throw Error();
    const launch = entry(agent, file);
    servers.crystal_browser = launch;
    const grant = JSON.stringify({
      root,
      agent,
      launch,
      key: crypto.randomBytes(24).toString('hex'),
      created: old === null,
    });
    replace(file, null, grant);
    try {
      replace(settings, old, JSON.stringify(config, null, 2) + '\n');
    } catch (e) {
      replace(file, grant, null);
      throw e;
    }
  } else {
    if (!prior) throw Error();
    const grant = JSON.parse(prior);
    replace(file, prior, null);
    if (JSON.stringify(servers.crystal_browser) !== JSON.stringify(grant.launch)) throw Error();
    delete servers.crystal_browser;
    if (!Object.keys(servers).length) delete config.mcpServers;
    replace(
      settings,
      old,
      grant.created && !Object.keys(config).length ? null : JSON.stringify(config, null, 2) + '\n',
    );
  }
}
function pinnedLauncher(expectedLauncher) {
  return expectedLauncher.replace(/([\\/])package-c-(?:[789]|[1-9]\d+)([\\/])/, '$1package-c-6$2');
}
function grantFor(storage, root, agent) {
  const { file, settings } = paths(storage, root, agent);
  const grant = JSON.parse(contents(file));
  if (!grant) throw Error();
  const expected = entry(agent, canonical(file));
  // Keep the approved stdio launcher in a previous sibling portable build.
  // Do not rewrite a live workspace, or accept an arbitrary executable path.
  const previous = grant.launch?.args?.[0];
  if (previous !== expected.args[0]) {
    const pinned = pinnedLauncher(expected.args[0]);
    if (previous !== pinned || canonical(previous) !== previous ||
        hash(fs.readFileSync(previous)) !== '12e0abc9e895575e9927dc4ccf35f7a4e790383935076b148ee003ba54148210') throw Error();
    expected.args[0] = previous;
  }
  if (
    grant.agent !== agent ||
    grant.root !== root ||
    JSON.stringify(grant.launch) !== JSON.stringify(expected) ||
    JSON.stringify(grant.launch) !==
      JSON.stringify(JSON.parse(contents(settings))?.mcpServers?.crystal_browser)
  )
    throw Error();
  endpoint(grant.key);
  return grant;
}
function install(context) {
  const { workspace, window, commands, ViewColumn, env } = require('vscode');
  const storage = context.globalStorageUri.fsPath;
  const active = new Map();
  const status = window.createStatusBarItem(
    'crystal.workspace.access',
    require('vscode').StatusBarAlignment.Left,
    98,
  );
  status.command = 'crystal.workspace.access';
  let browserGrant = false;
  function display() {
    status.text = browserGrant ? '$(unlock) Full Access · Browser' : '$(lock) Browser permissions';
    status.tooltip =
      'Provider permission settings and Crystal Browser access. Provider modes are managed by each extension.';
    status.backgroundColor = browserGrant
      ? new (require('vscode').ThemeColor)('statusBarItem.warningBackground')
      : undefined;
    status.show();
  }
  function revoke() {
    browserGrant = false;
    display();
  }
  display();
  context.subscriptions.push(
    status,
    commands.registerCommand('crystal.workspace.access', async () => {
      const choice = await window.showQuickPick(
        [
          {
            label: 'Claude Code',
            description: 'Official initial permission mode',
            key: 'claude',
            detail:
              'For this conversation, select the mode beside the Claude prompt. Crystal cannot override Auto.',
          },
          { label: 'Antigravity', description: 'Official settings', key: 'antigravity' },
          {
            label: browserGrant ? 'Ask before each browser action' : 'Allow browser actions for this window',
            description: 'Crystal Browser only',
            key: 'browser',
          },
          { label: 'Manage Browser Agents', description: 'Project MCP connections', key: 'manage' },
        ],
        { title: 'Browser permissions · Agent settings', placeHolder: 'Claude and Antigravity control their own command approvals' },
      );
      if (!choice) return;
      if (choice.key === 'claude')
        return commands.executeCommand(
          'workbench.action.openSettings',
          '@id:claudeCode.initialPermissionMode',
        );
      if (choice.key === 'antigravity') return commands.executeCommand('antigravity.openSettings');
      if (choice.key === 'manage') return commands.executeCommand('crystal.browser.agents');
      if (browserGrant) return revoke();
      const root = project();
      if (!root || !active.size)
        return window.showWarningMessage('Connect Browser Agents in a trusted local project first.');
      const detail =
        root +
        '\nConnected agents can open, read and interact with pages in their own Crystal tabs, including signed-in pages, without further Crystal prompts. Provider checks remain active. Revoke here or close the window.';
      if (
        (await window.showWarningMessage(
          'Allow Crystal Browser actions for this window?',
          { modal: true, detail },
          'Allow for window',
        )) === 'Allow for window' &&
        root === project() &&
        active.size
      ) {
        browserGrant = true;
        display();
      }
    }),
  );
  function project() {
    const [f] = workspace.workspaceFolders || [];
    if (
      !workspace.isTrusted ||
      env.remoteName ||
      workspace.workspaceFolders?.length !== 1 ||
      f.uri.scheme !== 'file'
    )
      return;
    return canonical(f.uri.fsPath);
  }
  function stop(agent) {
    if (browserGrant) revoke();
    active.get(agent)?.dispose();
    active.delete(agent);
  }
  function refresh() {
    for (const agent of Object.keys(vendors)) {
      stop(agent);
      const root = project();
      if (!root) continue;
      let grant;
      try {
        grant = grantFor(storage, root, agent);
      } catch {
        if (fs.existsSync(path.join(storage,'browser-'+hash(root)+'-'+agent+'.json')))
          window.showWarningMessage(vendors[agent]+' Browser connection mismatch. Review Browser Agents for this folder.');
        continue;
      }
      const bridge = controller({
        open: (url) => window.openBrowserTab(url, { viewColumn: ViewColumn.Beside, preserveFocus: true }),
        allowed: () => project() === root && grantFor(storage, root, agent).key === grant.key,
        approve: async (action, detail) =>
          browserGrant ||
          (await window.showWarningMessage(
            'Crystal Browser · ' + vendors[agent] + ' · ' + action + '?',
            { modal: true, detail: root + '\n' + detail },
            'Allow once',
          )) === 'Allow once',
      });
      let onClose;
      try {
        onClose = window.onDidCloseBrowserTab(bridge.closed);
      } catch {
        bridge.dispose();
        window.showWarningMessage('Integrated Browser API unavailable in this build. Browser Agents disabled.');
        continue;
      }
      const listener = serve(grant.key, (name, args) => bridge.run(name, args, agent), protocol);
      const item = {
        dispose() {
          bridge.dispose();
          onClose.dispose();
          listener.dispose();
        },
      };
      active.set(agent, item);
      listener.server.on('error', () => {
        if (active.get(agent) === item) stop(agent);
        window.showWarningMessage(
          'Crystal Browser connection unavailable. Check other windows for this project.',
        );
      });
    }
  }
  context.subscriptions.push(
    commands.registerCommand('crystal.browser.agents', async () => {
      const root = project();
      if (!root) return window.showWarningMessage('Open one trusted local folder for Browser Agents.');
      const items = Object.entries(vendors).map(([agent, label]) => {
        const enabled = fs.existsSync(paths(storage, root, agent).file);
        return {
          agent,
          label,
          enabled,
          description: enabled
            ? active.has(agent)
              ? 'Disconnect'
              : 'Remove inactive connection'
            : 'Connect',
        };
      });
      const choice = await window.showQuickPick(items, { title: 'Crystal Browser · Manage MCP connections' });
      if (!choice) return;
      const { agent, label, enabled } = choice;
      const action = enabled ? 'Disconnect' : 'Connect';
      const detail =
        paths(storage, root, agent).settings +
        '\nOnly Crystal Browser tools. Each action requires confirmation. Reconnect the provider after changes.';
      if (
        (await window.showWarningMessage(action + ' ' + label + '?', { modal: true, detail }, action)) !==
          action ||
        project() !== root
      )
        return;
      try {
        stop(agent);
        configure(storage, root, agent, !enabled);
        refresh();
        window.showInformationMessage(
          'Browser configuration updated. Restart the official agent and review its MCP permissions.',
        );
      } catch {
        window.showWarningMessage(
          'Check the project MCP configuration. Existing custom entries are preserved.',
        );
      }
    }),
    workspace.onDidGrantWorkspaceTrust(refresh),
    workspace.onDidChangeWorkspaceFolders(refresh),
    {
      dispose() {
        for (const agent of active.keys()) stop(agent);
      },
    },
  );
  refresh();
}
module.exports = { install, configure, grantFor, pinnedLauncher };
if (require.main === module) {
  try {
    const [mode, file] = process.argv.slice(2);
    if (mode !== 'stdio' || !path.isAbsolute(file)) throw Error();
    const { agent, root } = JSON.parse(contents(file));
    const storage = path.dirname(file);
    if (paths(storage, root, agent).file !== file) throw Error();
    const grant = grantFor(storage, root, agent);
    // The vendor can start before Foundation. Never replay any MCP input once connected.
    const deadline = Date.now()+15000;
    function connect(){
      let connected=false;
      const socket = require('node:net').connect(endpoint(grant.key));
      socket.once('connect', () => {
        connected=true;
        process.stdin.pipe(socket);
        socket.pipe(process.stdout);
      });
      socket.once('error', (error) => {
        if(!connected && ['ENOENT','ECONNREFUSED'].includes(error.code) && Date.now()<deadline){
          setTimeout(connect,300);
          return;
        }
        process.stderr.write('Open the trusted project in Crystal with Browser Agents enabled.\n');
        process.exitCode = 1;
      });
      socket.once('close', () => {if(connected)process.stdin.pause();});
    }
    connect();
  } catch {
    process.stderr.write('Crystal Browser configuration unavailable.\n');
    process.exitCode = 1;
  }
}
