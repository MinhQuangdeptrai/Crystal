'use strict';
const path = require('node:path').posix;
const { secret } = require('./scope.cjs');
let ts;
function compiler() {
  // Resolve against Crystal's shipped language service, never a target repository.
  if (!ts) {
    const shipped = '../../node_modules/typescript/lib/typescript.js';
    const dev =
      '../../../.crystal-local/VSCode-win32-x64/resources/app/extensions/node_modules/typescript/lib/typescript.js';
    ts = require(
      require('node:fs').existsSync(require('node:path').resolve(__dirname, shipped)) ? shipped : dev,
    );
  }
  return ts;
}
function terms(value) {
  return (
    value
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .match(/[\p{L}\p{N}]{2,48}/gu) || []
  );
}
function parse(file, source) {
  const symbols = [],
    imports = [],
    entries = [];
  const base = path.basename(file);
  const kind = /^(platformio\.ini|sketch\.ya?ml|library\.properties|boards\.txt|platform\.txt)$/i.test(base)
    ? 'configuration'
    : /^(agents|claude|contributing|rules|instructions)\.md$/i.test(base)
      ? 'rules'
      : /(^|\/)(__tests__|tests?|specs?)\/|[._-](spec|test)\.|^test_/i.test(file)
        ? 'test'
        : /\.(mdx?|rst|txt)$/i.test(file)
          ? 'documentation'
          : /\.(jsonc?|toml|ya?ml|godot)$|Dockerfile|Makefile/i.test(base)
            ? 'configuration'
            : 'source';
  const symbol = (name, line, type) => {
    if (name && /^[\p{L}_$][\p{L}_$\d]{0,99}$/u.test(name) && !secret.test(name) && symbols.length < 400)
      symbols.push({ name, line, type });
  };
  const dep = (spec, line, type = 'import') => {
    if (
      typeof spec === 'string' &&
      spec.length <= 200 &&
      !secret.test(spec) &&
      /^[\w@./-]+$|^res:\/\/[\w./-]+$/.test(spec) &&
      imports.length < 160
    )
      imports.push({ spec, line, type });
  };
  if (/^(?:main|index|app|extension|__main__)\./i.test(base)) entries.push('name candidate');
  if (base === 'package.json') {
    try {
      const json = JSON.parse(source);
      for (const k of ['main', 'module', 'bin'])
        if (typeof json[k] === 'string') dep('./' + json[k].replace(/^\.\//, ''), 1, 'manifest ' + k);
    } catch {
      /* Only valid manifests are used for links. */
    }
  }
  if (/\.[cm]?[jt]sx?$/.test(file)) {
    const t = compiler();
    const tree = t.createSourceFile(file, source, t.ScriptTarget.Latest, false);
    const visit = (node) => {
      const line = () => tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1;
      if (
        t.isFunctionDeclaration(node) ||
        t.isClassDeclaration(node) ||
        t.isMethodDeclaration(node) ||
        t.isInterfaceDeclaration(node) ||
        t.isEnumDeclaration(node) ||
        t.isTypeAliasDeclaration(node) ||
        t.isVariableDeclaration(node)
      )
        symbol(node.name?.text, line(), t.SyntaxKind[node.kind]);
      if (t.isImportDeclaration(node) || t.isExportDeclaration(node)) dep(node.moduleSpecifier?.text, line());
      if (
        t.isCallExpression(node) &&
        (node.expression.kind === t.SyntaxKind.ImportKeyword || node.expression.text === 'require') &&
        node.arguments[0] &&
        t.isStringLiteral(node.arguments[0])
      )
        dep(node.arguments[0].text, line());
    };
    const queue = [tree];
    while (queue.length) {
      const n = queue.pop();
      visit(n);
      t.forEachChild(n, (child) => {
        queue.push(child);
      });
    }
  } else {
    const lines = source.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].slice(0, 1500);
      if (/\.(ino|pde|c|cc|cpp|cxx|h|hh|hxx|hpp)$/i.test(file)) {
        const include = l.match(/^\s*#\s*include\s*([<"])([^>"]+)[>"]/);
        if (include) dep((include[1] === '"' ? './' : '') + include[2], i + 1, 'include');
        const fn = l.match(/^\s*(?:[\w:*&]+\s+)+([\w]+)\s*\([^;]*\)\s*(?:\{|$)/);
        if (fn) {
          symbol(fn[1], i + 1, 'function');
          if (['setup', 'loop'].includes(fn[1])) entries.push('Arduino ' + fn[1]);
        }
      }
      if (/^(sketch\.ya?ml|platformio\.ini|library\.properties)$/i.test(base)) {
        const m = l.match(/^\s*(?:default_fqbn|fqbn|board|lib_deps|depends)\s*[:=]\s*([\w.:@-]+)/);
        if (m) dep(m[1].replaceAll(':', '/'), i + 1, 'firmware dependency');
      }
      if (/\.(gd|py|lua[u]?|ps1)$/.test(file)) {
        const m = l.match(
          /^\s*(?:(?:local|static|async)\s+)?(class_name|func|function|class|def|const|signal|enum)\s+([\w$]+)/i,
        );
        if (m) symbol(m[2], i + 1, m[1]);
      }
      if (file.endsWith('.py')) {
        const m = l.match(/^\s*(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))/);
        if (m) dep(m[1] || m[2], i + 1, 'python');
        if (/^if __name__\s*==\s*['"]__main__/.test(l)) entries.push('python main guard');
      }
      if (/\.(gd|godot|tscn|lua[u]?)$/.test(file)) {
        for (const m of l.matchAll(
          /(?:\b(?:load|preload|require)\s*\(?\s*|(?:path|run\/main_scene)=)["']([^"']+)["']/g,
        ))
          dep(m[1], i + 1, l.includes('run/main_scene=') ? 'main scene' : 'load');
      }
    }
  }
  // FTS retains only a bounded set of normalized terms, including terms in literals.
  const words = new Set();
  for (const word of terms(source.slice(0, 64000))) {
    if (words.size >= 1000) break;
    if (word.length <= 30 && !/\d{6}/.test(word) && !secret.test(word)) words.add(word);
  }
  return { kind, symbols, imports, entries, words: [...words].join(' ') };
}
function targets(file, { spec, type }) {
  let stem;
  if (spec.startsWith('res://')) stem = spec.slice(6);
  else if (type === 'python') {
    const dots = spec.match(/^\.+/)?.[0]?.length || 0;
    const suffix = spec.slice(dots).replaceAll('.', '/');
    stem = dots ? path.join(path.dirname(file), '../'.repeat(dots - 1), suffix) : suffix;
  } else if (spec.startsWith('.')) stem = path.join(path.dirname(file), spec);
  else return [];
  if (!stem || stem.startsWith('../')) return [];
  return type === 'python'
    ? [stem + '.py', stem + '/__init__.py']
    : [
        stem,
        ...['.js', '.ts', '.tsx', '.jsx', '.cjs', '.mjs', '.json', '/index.js', '/index.ts'].map(
          (ext) => stem + ext,
        ),
      ];
}
module.exports = { terms, parse, targets };
