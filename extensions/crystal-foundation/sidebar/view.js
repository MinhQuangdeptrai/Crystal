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
for (const [key, label] of Object.entries(vendors))
  button(
    document.querySelector('.tools'),
    label + ' · Open official history',
    icons[key],
    () => send('picker', null, key),
    label,
  );
for (const [action, label, icon] of [
  ['brain', 'Project Brain', 0xeace],
  ['review', 'Code Review', 0xeae1],
  ['explorer', 'Explorer', 0xea83],
  ['browser', 'Browser', 0xeb01],
  ['browserAgents', 'Browser Agents', 0xeb15],
  ['extensions', 'Extensions', 0xeae6],
  ['usage', 'Usage', 0xeb03],
  ['settings', 'Settings', 0xeaf8],
])
  button(document.querySelector('footer'), label, icon, () => send(action), label);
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
  const pos = main.scrollTop;
  const focused = main.contains(document.activeElement) ? document.activeElement.title : null;
  main.replaceChildren();
  const head = section('Projects');
  button(head, 'Open project', 0xeaf7, () => send('folder'));
  button(head, 'Refresh conversations', 0xeb37, () => send('refresh'));
  if (!model.trusted) {
    node(main, 'p', 'History requires a trusted local workspace.');
    return;
  }
  const query = input.value.trim().toLowerCase();
  if (!model.projects.length) node(main, 'p', 'Open a project to see its conversations.');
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
    const visible = all ? rows : rows.filter((r,i) => i < 4 || r.provider+r.id === model.active);
    visible.forEach((r) => conversation(nested, r, false));
    if (!query && rows.length > 4) {
      const text = all ? 'Show less' : 'Show all ' + rows.length;
      button(nested,text,0xea7c,()=>{
        if (all) expanded.delete(p.id);
        else expanded.add(p.id);
        render();
      },text);
    }
  }
  if (query && !count) node(main, 'p', 'No matching conversations.');
  if (!query) {
    section('Recent conversations');
    model.rows.slice(0, 6).forEach((r) => conversation(main, r, true));
    if (!model.rows.length) node(main, 'p', 'No recent conversations.');
    node(main, 'p', 'Use the link icon on a project to add Antigravity CLI history.');
  }
  model.issues.forEach((text) => node(main, 'p', text));
  if (focused)
    [...main.querySelectorAll('button')].find((b) => b.title === focused)?.focus({ preventScroll: true });
  main.scrollTop = pos;
}
input.oninput = render;
window.addEventListener('message', ({ data }) => {
  if (data.search) {
    input.focus();
    input.select();
    return;
  }
  model = data;
  render();
});
send('refresh');
