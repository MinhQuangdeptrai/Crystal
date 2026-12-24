'use strict';
// Run from the Crystal repository after preparing the audited Windows sources.
const fs = require('node:fs'),
  p = require('node:path'),
  os = require('node:os'),
  assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const src = p.resolve('.crystal-local/jcode-audit'),
  out = p.resolve('.crystal-local/jcode-lab/notices');
const cargo = process.env.CARGO_HOME || p.join(os.homedir(), '.cargo');
const sources = p.join(cargo, 'registry/src'),
  git = p.join(cargo, 'git/checkouts');
const env = { ...process.env, CARGO_BUILD_RUSTC_WRAPPER: '', RUSTC_WRAPPER: '' };
delete env.VILAO_API_KEY;
const deps = new Map();
for (const [pkg, edges] of [
  ['jcode', 'normal'],
  ['jcode-harness-api-server', 'normal,build'],
]) {
  const lines = execFileSync(
    'cargo',
    [
      'tree',
      '--locked',
      '--offline',
      '--target',
      'x86_64-pc-windows-msvc',
      '-p',
      pkg,
      '--edges',
      edges,
      '--prefix',
      'none',
      '--format',
      '{p} | {l}',
    ],
    { cwd: src, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  for (const line of lines.trimEnd().split(/\r?\n/)) {
    const [spec, license] = line.replace(/ \(\*\)$/, '').split(' | ');
    const [name, version] = spec.split(' ');
    const id = name + '-' + version.slice(1);
    if (spec.includes(src) && !name.startsWith('ratatui')) continue;
    assert(license && !license.includes('GPL'), id);
    deps.set(id, { license, name, version: version.slice(1) });
  }
}
fs.mkdirSync(out, { recursive: true });
const list = [],
  texts = new Map(),
  missing = [];
for (const [id, { license, name, version }] of [...deps].sort()) {
  let dir = fs
    .readdirSync(sources)
    .map((d) => p.join(sources, d, id))
    .find((d) => fs.existsSync(d));
  let url = 'https://crates.io/crates/' + name + '/' + version;
  if (['ratatui-core', 'ratatui-widgets'].includes(name)) {
    dir = p.join(src, 'vendor/ratatui-jcode');
    url = 'https://github.com/1jehuang/jcode/tree/v1.11.7/vendor/ratatui-jcode';
  }
  if (['agentgrep', 'mermaid-rs-renderer'].includes(name)) {
    const path = p.join(
      git,
      fs.readdirSync(git).find((n) => n.startsWith(name + '-')),
    );
    const rev = name === 'agentgrep' ? 'ff7ba82' : '2f993bd';
    dir = p.join(path, rev);
    url = 'https://github.com/1jehuang/' + name + '/tree/' + rev;
  }
  assert(dir, id);
  const files = fs
    .readdirSync(dir)
    .filter(
      (f) =>
        /^(licen[sc]e|notice|copyright|copying)([-_.]|$)/i.test(f) && fs.lstatSync(p.join(dir, f)).isFile(),
    );
  if (!files.length) missing.push(id);
  list.push([id, license, url, files.join(', ')].join(' | '));
  for (const f of files) {
    const text = fs.readFileSync(p.join(dir, f), 'utf8').trim();
    if (!texts.has(text)) texts.set(text, []);
    texts.get(text).push(id + '/' + f);
  }
  if (license === 'MPL-2.0') {
    for (const file of ['src', 'Cargo.toml', 'Cargo.toml.orig', 'LICENSE.txt', 'README.md'])
      fs.cpSync(p.join(dir, file), p.join(out, id, file), { recursive: true });
  }
}
const header = [
  'Jcode v1.11.7 Windows x64 and standalone harness bridge',
  'Source https://github.com/1jehuang/jcode/tree/632b29e76cfe615b0e34253b025a10447ad241c3',
  'The packaged runtime includes the Jcode, SDK and JavaScript dependency licenses.',
  'The Rust inventory follows the Windows Cargo graph. It is not a binary-level SBOM.',
  'Unmodified option-ext source is alongside this file. See its MPL-2.0 license.',
  'Packages with no top-level license text in the source archive: ' + missing.join(', '),
];
fs.writeFileSync(
  p.join(out, 'Jcode-notices.txt'),
  [...header, '', ...list, '', ...[...texts].map(([text, refs]) => refs.join(', ') + '\n\n' + text)].join(
    '\n\n',
  ),
);
console.log(
  'Dependency records',
  list.length,
  'distinct license files',
  texts.size,
  'missing top-level notice',
  missing.length,
  missing.slice(0, 15),
);
