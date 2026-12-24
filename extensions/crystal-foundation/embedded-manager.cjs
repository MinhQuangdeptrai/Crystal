'use strict';
const { run, list } = require('./arduino.cjs');
const fw = require('./firmware.cjs');
async function manage(kind, ui, exec) {
  const core = kind === 'core';
  const title = core ? 'Board Manager' : 'Library Manager';
  const choose = (items, label) =>
    ui.showQuickPick(items, { title: title + ' · ' + label, matchOnDescription: true });
  const task = await choose(
    ['Search and install', 'Installed · change version or remove', 'Refresh index'],
    'Crystal environment',
  );
  if (!task) return;
  if (task === 'Refresh index') return exec([kind, 'update-index']);
  let name, releases, version, op;
  if (task.startsWith('Installed')) {
    const installed = core
      ? list((await run(['core', 'list']))?.platforms).map((p) => ({ name: p.id, version: p.installed_version }))
      : await fw.libraries();
    if (!installed.length) return void ui.showInformationMessage('No installed packages. Choose ' + title + ' → Search and install.');
    const pick = await choose(
      installed.map((l) => ({ label: l.name, description: l.version })),
      'Installed',
    );
    if (!pick) return;
    name = pick.label;
    op = await choose(['Install another version', 'Update to latest', 'Remove'], name);
    if (!op) return;
  }
  if (op !== 'Remove') {
    const term =
      name ||
      (await ui.showInputBox({
        title,
        prompt: core ? 'Search platforms, e.g. avr or esp32' : 'Library name, e.g. Servo',
      }));
    if (!term || term.startsWith('-')) return;
    const data = await run([kind, 'search', term]);
    const items = list(core ? data?.platforms : data?.libraries);
    const choices = items.map((p) => ({
      label: core ? p.id : p.name,
      description: core ? p.latest_version : p.latest?.version,
      releases: p.releases,
    }));
    if (!choices.length)
      return void ui.showInformationMessage('No matches. Refresh the index or narrow the query.');
    const choice = name ? choices.find((x) => x.label === name) : await choose(choices, 'Search results');
    if (!choice) return;
    name = choice.label;
    releases = choice.releases;
    if (!releases || !Object.keys(releases).length)
      return void ui.showInformationMessage('No versions available. Refresh the index and try again.');
    version =
      op === 'Update to latest'
        ? choice.description
        : await choose(
            Object.keys(releases)
              .reverse()
              .map((v) => ({ label: v, description: v === choice.description ? 'Latest' : '' })),
            name,
          ).then((x) => x?.label);
    if (!version) return;
  }
  if (!name || name.startsWith('-')) throw Error('Invalid package');
  const remove = op === 'Remove';
  const args = [kind, remove ? 'uninstall' : 'install', remove ? name : name + '@' + version];
  if (core) args.push(remove ? '--skip-pre-uninstall' : '--skip-post-install');
  const action = remove ? 'Remove' : 'Install';
  const detail =
    'This affects all Crystal projects using this managed environment.' +
    (core
      ? ' Board packages provide executable build tools.'
      : ' Installation includes dependencies declared by the library.');
  if ((await ui.showWarningMessage(action + ' ' + args[2] + '?', { modal: true, detail }, action)) === action)
    await exec(args);
}
async function selectBoard(ui) {
  const boards = list((await run(['board', 'listall']))?.boards).filter(b=>b.name && b.fqbn);
  if (!boards.length) {
    void ui.showInformationMessage('No boards installed. Open Board Manager → Search and install → avr or esp32.');
    return;
  }
  const entry = await ui.showQuickPick(
    boards.map((b) => ({ label: b.name, description: b.fqbn })),
    { title: 'Select board', matchOnDescription: true },
  );
  if (entry) return { fqbn: entry.description, board: entry.label, options: {} };
}
async function options(ui, config) {
  const config_options = list((await fw.details(config))?.config_options)
    .map(opt=>({...opt,values:list(opt.values)})).filter(opt=>opt.values.length);
  if (!config_options.length) return void ui.showInformationMessage('This board has no configurable options.');
  const pick = await ui.showQuickPick(
    config_options.map((opt) => ({
      label: opt.option_label,
      description: config.options?.[opt.option] || opt.values.find((x) => x.selected)?.value,
      opt,
    })),
    { title: 'Build and upload options' },
  );
  if (!pick) return;
  const value = await ui.showQuickPick(
    pick.opt.values.map((v) => ({ label: v.value_label, description: v.value })),
    { title: pick.label },
  );
  if (value) return { options: { ...config.options, [pick.opt.option]: value.description } };
}
module.exports = { manage, selectBoard, options };
