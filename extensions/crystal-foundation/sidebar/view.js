'use strict';
const host = acquireVsCodeApi();
const main = document.querySelector('main');
const input = document.querySelector('input');
const folded = new Set(host.getState()?.folded || []);
const expanded = new Set();
let model;
const send = (action, id, key) => host.postMessage({ action, id, key });
function node(parent, tag, text, cls) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  parent.append(el);
  return el;
}
function button(parent, title, icon, click, text) {
  const el = node(parent, 'button');
  el.setAttribute('aria-label', title);
  el.title = title;
  el.onclick = click;
  if (icon) node(el, 'i', String.fromCodePoint(icon)).setAttribute('aria-hidden', 'true');
  if (text) node(el, 'span', text);
  return el;
}
const vendors = { claude: 'Claude Code', antigravity: 'Antigravity' };
const icons = { claude: 0xec10, antigravity: 0xeac7 };
const nav = document.querySelector('nav');
const footer = document.querySelector('footer');
const shortcut = (parent, action, label, icon) => button(parent, label, icon, () => send(action), label);
for (const [action, label, icon] of [
  ['code', 'Code', 0xeac4],
  ['embedded', 'Arduino', 0xeabe],
  ['browser', 'Browser', 0xeb01],
])
  shortcut(nav, action, label, icon);
const more = button(
  nav,
  'More',
  0xea7c,
  () => {
    extra.hidden = !extra.hidden;
    more.setAttribute('aria-expanded', String(!extra.hidden));
    more.lastChild.textContent = extra.hidden ? 'More' : 'Less';
  },
  'More',
);
more.setAttribute('aria-expanded', 'false');
const extra = node(nav, 'div');
extra.id = 'extra';
extra.hidden = true;
shortcut(extra, 'brain', 'Project Brain', 0xeace);
shortcut(extra, 'review', 'Code Review', 0xeae1);
shortcut(extra, 'snapshots', 'Snapshots', 0xea82);
shortcut(extra, 'extensions', 'Extensions', 0xeae6);
shortcut(extra, 'edits', 'Toggle CLI Auto Edits', 0xea73);
shortcut(extra, 'explorer', 'Explorer', 0xea83);
shortcut(extra, 'browserAgents', 'Browser Agents', 0xeb15);
for (const [key, label] of Object.entries(vendors))
  button(extra, label + ' history', icons[key], () => send('picker', null, key), label + ' history');
shortcut(footer, 'settings', 'Settings', 0xeaf8);
button(footer, 'Usage', 0xeb03, () => send('usage'));
button(footer, 'Switch workspace mode', 0xebf3, () => send('mode'));
const find = document.querySelector('#find');
function search(show) {
  input.parentElement.hidden = !show;
  if (show) {
    input.focus();
    input.select();
  } else {
    input.value = '';
    render();
    find.focus();
  }
}
find.onclick = () => search(input.parentElement.hidden);
input.onkeydown = (e) => {
  if (e.key === 'Escape') search(false);
};
document.querySelector('#new').onclick = () => send('new');
function age(t) {
  const minutes = Math.max(0, Math.floor((Date.now() - t) / 60000));
  return minutes < 1
    ? 'now'
    : minutes < 60
      ? minutes + 'm'
      : minutes < 1440
        ? Math.floor(minutes / 60) + 'h'
        : Math.floor(minutes / 1440) + 'd';
}
function conversation(parent, r, recent) {
  const key = r.provider + r.id;
  const project = model.projects.find((p) => p.id === r.project);
  const line = node(parent, 'div', '', 'line');
  const vendor = vendors[r.provider];
  const title =
    vendor +
    ' · ' +
    project.name +
    ' · ' +
    r.title +
    '\n' +
    new Date(r.time).toLocaleString() +
    '\nResume in the official CLI';
  const b = button(line, title, icons[r.provider], () => send('resume', r.project, key), r.title);
  b.className = 'grow';
  b.firstChild.className = r.provider;
  if (model.active === key) {
    line.dataset.active = 'true';
    b.setAttribute('aria-current', 'true');
  }
  if (recent) node(b.querySelector('span'), 'small', ' · ' + project.name);
  node(b, 'time', age(r.time));
  button(line, 'Manage ' + r.title, 0xea7c, () => send('manage', r.project, key));
}
function section(title) {
  const el = node(main, 'section');
  node(el, 'strong', title);
  return el;
}
function render() {
  if (!model) return;
  const change = model.trusted && model.latest;
  const box = document.querySelector('#changes');
  box.hidden = !change;
  box.replaceChildren();
  if (change) {
    const totals = change.counts;
    const stats = totals ? '  +' + totals.plus + ' −' + totals.minus : '';
    node(box, 'small', 'Snapshot · ' + (change.file || change.count + ' files') + stats);
    const actions = node(box, 'div');
    button(actions, 'Review latest snapshot', 0xeae1, () => send('compare', change.batch), 'Review');
    button(actions, 'Restore ' + (change.file || change.count + ' files'), 0xea82, () => send('rollback', change.batch), 'Rollback');
  }
  const pos = main.parentElement.scrollTop;
  const focused = main.contains(document.activeElement) ? document.activeElement.title : null;
  main.replaceChildren();
  const head = section('Projects');
  button(head, 'Open and trust project', 0xeaf7, () => send('folder'));
  button(head, 'Refresh conversations', 0xeb37, () => send('refresh'));
  if (!model.trusted) {
    node(main, 'p', 'Restricted Mode · Project history unavailable.');
    button(main, 'Manage Workspace Trust', 0xeb25, () => send('trust'), 'Manage Workspace Trust');
    return;
  }
  const query = input.value.trim().toLowerCase();
  if (!model.projects.length) button(main, 'Open and trust project', 0xeaf7, () => send('folder'), 'Open and trust folder…');
  let count = 0;
  for (const p of model.projects) {
    const rows = model.rows.filter(
      (r) =>
        r.project === p.id && [p.name, r.title, vendors[r.provider]].join(' ').toLowerCase().includes(query),
    );
    if (query && !rows.length) continue;
    count += rows.length;
    const line = node(main, 'div', '', 'line');
    line.dataset.current = String(p.current);
    const closed = !query && folded.has(p.id);
    const toggle = button(line, 'Toggle ' + p.name, closed ? 0xeab6 : 0xeab4, () => {
      if (query) input.value = '';
      if (closed) folded.delete(p.id);
      else folded.add(p.id);
      host.setState({ folded: [...folded] });
      render();
    });
    toggle.setAttribute('aria-expanded', String(!closed));
    const open = button(line, p.dir, p.current ? 0xeaf7 : 0xea83, () => send('project', p.id), p.name);
    open.className = 'grow';
    if (p.missing) open.disabled = true;
    if (!p.missing) button(line, 'Link Antigravity CLI conversation', 0xeb15, () => send('link', p.id));
    if (!p.current) button(line, 'Forget project and local links', 0xea76, () => send('forget', p.id));
    if (closed) continue;
    const nested = node(main, 'div', '', 'nested');
    if (!rows.length) node(nested, 'p', p.missing ? 'Folder unavailable' : 'No indexed conversations');
    const all = query || expanded.has(p.id);
    const visible = all ? rows : rows.filter((r, i) => i < 4 || r.provider + r.id === model.active);
    visible.forEach((r) => conversation(nested, r, false));
    if (!query && rows.length > 4) {
      const text = all ? 'Show less' : 'Show all ' + rows.length;
      button(
        nested,
        text,
        0xea7c,
        () => {
          if (all) expanded.delete(p.id);
          else expanded.add(p.id);
          render();
        },
        text,
      );
    }
  }
  if (query && !count) node(main, 'p', 'No matching conversations.');
  if (!query) {
    if (model.rows.length) section('Recents');
    model.rows.slice(0, 6).forEach((r) => conversation(main, r, true));
  }
  model.issues.forEach((text) => node(main, 'p', text));
  if (focused)
    [...main.querySelectorAll('button')].find((b) => b.title === focused)?.focus({ preventScroll: true });
  main.parentElement.scrollTop = pos;
}
input.oninput = render;
window.addEventListener('message', ({ data }) => {
  if (data.search) {
    search(true);
    return;
  }
  model = data;
  render();
});
send('refresh');
