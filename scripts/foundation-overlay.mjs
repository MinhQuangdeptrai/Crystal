import { cp, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const extensionsGallery = {
  serviceUrl: 'https://open-vsx.org/vscode/gallery',
  itemUrl: 'https://open-vsx.org/vscode/item',
  resourceUrlTemplate: 'https://open-vsx.org/vscode/unpkg/{publisher}/{name}/{version}/{path}',
};

export async function applyFoundation(candidate) {
  const app = join(candidate, 'resources', 'app');
  const path = join(app, 'product.json');
  const product = JSON.parse(await readFile(path, 'utf8'));
  if (product.applicationName !== 'crystal' || product.win32AppUserModelId !== 'CrystalIDE.Crystal') {
    throw new Error('Expected a packaged Crystal product.');
  }
  await cp(join(root, 'extensions', 'crystal-foundation'), join(app, 'extensions', 'crystal-foundation'), {
    recursive: true,
  });
  await cp(join(root, 'branding', 'crystal-symbol.svg'), join(app, 'extensions', 'crystal-foundation', 'sidebar', 'symbol.svg'));
  await cp(join(root,'scripts','m8-setup.ps1'),join(app,'extensions','crystal-foundation','m8-setup.ps1'));
  await cp(join(root, 'registry', 'open-vsx-sign'), join(app, 'node_modules', '@vscode', 'vsce-sign'), {
    recursive: true,
  });
  const temporary = path + '.crystal-foundation.tmp';
  await writeFile(temporary, JSON.stringify({ ...product, extensionsGallery }, null, '\t') + '\n');
  await rename(temporary, path);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await applyFoundation(join(root, '.crystal-local', 'VSCode-win32-x64'));
}
