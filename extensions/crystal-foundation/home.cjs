'use strict';

const { readFileSync } = require('node:fs');
const { randomBytes } = require('node:crypto');
const { join } = require('node:path');

const css = readFileSync(join(__dirname, 'home.css'), 'utf8');
const logo = readFileSync(join(__dirname, 'brand.svg'), 'utf8');
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c]);
const action = (id, label, style = '') =>
  `<button type="button" data-action="${id}" class="${style}">${escape(label)}</button>`;

function createPage(context, { id, title, actions, render }) {
  const vscode = require('vscode');
  const { window, ViewColumn } = vscode;
  let panel;
  let currentActions = new Map();

  function update() {
    if (!panel) return;
    const nonce = randomBytes(18).toString('base64');
    const model = actions();
    currentActions = model.commands;
    panel.webview.html = `<!doctype html>
      <html lang="en"><head><meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'">
      <title>${escape(title)}</title><style nonce="${nonce}">${css}</style></head>
      <body><main>${render(model)}</main>
      <script nonce="${nonce}">
        const api = acquireVsCodeApi();
        document.addEventListener('click', (event) => {
          const button = event.target.closest('button[data-action]');
          if (button && !button.disabled) api.postMessage({ action: button.dataset.action });
        });
      </script></body></html>`;
  }

  function open(column = ViewColumn.Active) {
    if (panel) {
      panel.reveal();
      update();
      return;
    }
    const created = window.createWebviewPanel(id, title, column, {
      enableScripts: true,
      enableCommandUris: false,
      localResourceRoots: [],
    });
    panel = created;
    const listener = panel.webview.onDidReceiveMessage(async (message) => {
      if (!message || typeof message.action !== 'string' || panel !== created || !panel.active) return;
      const run = currentActions.get(message.action);
      if (!run) return;
      try {
        await run();
      } catch {
        window.showErrorMessage('Crystal could not complete this action.');
      }
    });
    panel.onDidDispose(() => {
      listener.dispose();
      panel = undefined;
      currentActions.clear();
    });
    update();
  }

  context.subscriptions.push({ dispose: () => panel?.dispose() });
  return { open, update, close: () => panel?.dispose() };
}

function renderHome({ project, clients }) {
  const agentCards = clients.map(({ key, label, status, installed, restricted }) => `
    <article class="card agent">
      <div class="card-heading"><h3>${escape(label)}</h3><span class="state">${escape(status)}</span></div>
      <p>${restricted ? 'Review Workspace Trust to enable agents for this project.' :
        installed ? 'Sign in and manage sessions in the official extension.' :
          'Install the official extension from Open VSX or an authorized VSIX.'}</p>
      <div class="actions">
        ${restricted ? action('trust', 'Review Workspace Trust') : `
          ${action(key, installed ? 'Open ' + label : 'Find ' + label)}
          ${action(key + 'Sessions', installed ? 'Conversations' : 'Install from VSIX')}`}
      </div>
    </article>`).join('');
  return `
    <header class="product"><div class="mark" aria-hidden="true">${logo}</div><span>Crystal</span><span class="version">0.2 Alpha</span>
      ${action('developer', 'Developer Mode', 'subtle mode')}</header>
    <section class="hero" aria-labelledby="home-title">
      <h1 id="home-title">An IDE that understands your project.</h1>
      <p>${project ? 'Working in ' + escape(project) : 'Open a project to work with your agents, review changes and keep decisions in Crystal Brain.'}</p>
      <div class="actions">
        ${action('openProject', 'Open project', 'primary')}
        ${action('createProject', 'Create project')}
        ${action('recent', 'Recent projects', 'subtle')}
      </div>
    </section>
    <section aria-labelledby="agents-title">
      <h2 id="agents-title">Agents</h2><div class="cards">${agentCards}</div>
    </section>
    <section aria-labelledby="project-title">
      <h2 id="project-title">Project tools</h2>
      <div class="tool-grid">
        ${action('brain', 'Crystal Brain')}
        ${action('context', 'Context Inspector')}
        ${action('browser', 'Browser')}
        ${action('usage', 'Usage')}
      </div>
    </section>`;
}

module.exports = { action, createPage, escape, renderHome };
