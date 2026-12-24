import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = dirname(fileURLToPath(import.meta.url));
const stage = resolve(directory, '../.crystal-local/m1-code-oss');
const expectedHead = '5333c1dd678257d8b3d71cbd683e0923ad2d3d0d';
const head = execFileSync('git', ['-C', stage, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (head !== expectedHead) {
	throw new Error('The Crystal M1 overlay requires the pinned Code - OSS staging worktree.');
}
const identity = JSON.parse(await readFile(resolve(directory, '../release/identity.json'), 'utf8'));
const productPath = join(stage, 'product.json');
const product = JSON.parse(await readFile(productPath, 'utf8'));
Object.assign(product, {
	nameShort: identity.productName,
	nameLong: identity.productName,
	applicationName: 'crystal',
	dataFolderName: '.crystal',
	sharedDataFolderName: '.crystal-shared',
	win32MutexName: 'crystal-ide',
	serverApplicationName: 'crystal-server',
	serverDataFolderName: '.crystal-server',
	tunnelApplicationName: 'crystal-tunnel',
	win32DirName: 'Crystal',
	win32NameVersion: identity.releaseName,
	win32RegValueName: 'CrystalIDE',
	win32ShellNameShort: '&Crystal',
	win32AppUserModelId: 'CrystalIDE.Crystal',
	win32x64AppId: '{{F3FAC801-84EE-4251-903A-97453DADDF43}',
	win32x64UserAppId: '{{FC46C67E-8C1F-4EC8-83FA-A40DB278E0E6}',
	win32TunnelServiceMutex: 'crystal-ide-tunnelservice',
	win32TunnelMutex: 'crystal-ide-tunnel',
	urlProtocol: 'crystal',
});
await writeFile(productPath, JSON.stringify(product, null, '\t') + '\n');

async function replace(relative, before, after) {
	const file = join(stage, relative);
	const src = (await readFile(file, 'utf8')).replaceAll('\r\n', '\n');
	if (src.includes(after)) {
		return;
	}
	const index = src.indexOf(before);
	if (index < 0 || src.indexOf(before, index + before.length) !== -1) {
		throw new Error('Expected exactly one pinned source anchor in ' + relative);
	}
	await writeFile(file, src.slice(0, index) + after + src.slice(index + before.length));
}

const welcome = 'src/vs/workbench/contrib/welcomeGettingStarted/browser/gettingStarted.ts';
await replace(welcome, "import { Schemas, matchesScheme } from '../../../../base/common/network.js';",
	"import { FileAccess, Schemas, matchesScheme } from '../../../../base/common/network.js';");
await replace(welcome, [
	"$('h1.product-name.caption', {}, this.productService.nameLong),",
	"\t\t\t$('p.subtitle.description', {}, localize({ key: 'gettingStarted.editingEvolved', comment: ['Shown as subtitle on the Welcome page.'] }, \"Editing evolved\"))"
].join('\n'), [
	"$('h1.product-name.caption', {}, $('img', {",
	"\t\t\t\tsrc: FileAccess.asBrowserUri('vs/workbench/browser/media/crystal-vertical-dark.png').toString(true),",
	'\t\t\t\talt: ' + JSON.stringify(identity.productName + '. ' + identity.tagline) + ',',
	'\t\t\t\twidth: 260,',
	"\t\t\t\tstyle: 'display: block; max-width: 100%; height: auto; border-radius: 8px'",
	'\t\t\t}))'
].join('\n'));
await replace('src/vs/workbench/contrib/welcomeGettingStarted/browser/media/gettingStarted.css',
	'grid-template-rows: 25% minmax(min-content, auto) min-content;',
	'grid-template-rows: minmax(min-content, 25%) minmax(min-content, auto) min-content;');
await replace('src/vs/workbench/contrib/welcomeGettingStarted/common/gettingStartedContent.ts',
	'localize(\'gettingStarted.setup.title\', "Get started with VS Code")',
	'localize(\'gettingStarted.setup.title\', ' + JSON.stringify('Get started with ' + identity.productName) + ')');
await replace('src/vs/workbench/contrib/welcomeOnboarding/browser/onboardingVariationA.ts',
	'localize(\'onboarding.signIn.heroTitle\', "Welcome to VS Code")',
	'localize(\'onboarding.signIn.heroTitle\', ' + JSON.stringify('Welcome to ' + identity.productName) + ')');

const browserDialogs = 'src/vs/workbench/browser/parts/dialogs/dialogHandler.ts';
await replace(browserDialogs, "import { IMarkdownString } from '../../../../base/common/htmlContent.js';",
	"import { IMarkdownString, MarkdownString } from '../../../../base/common/htmlContent.js';\nimport { FileAccess } from '../../../../base/common/network.js';");
await replace(browserDialogs,
	'\tasync about(title: string, details: string, detailsToCopy: string): Promise<void> {',
	'\tasync about(_title: string, details: string, detailsToCopy: string): Promise<void> {\n' +
	"\t\tconst logo = FileAccess.asBrowserUri('vs/workbench/browser/media/crystal-horizontal-dark.png');\n" +
	"\t\tconst brandedDetails = new MarkdownString('![" + identity.productName + "](' + logo.toString(true) + '|width=260)\\n\\n').appendText(details);");
await replace(browserDialogs, '\t\t\tSeverity.Info,\n\t\t\ttitle,',
	'\t\t\tSeverity.Info,\n\t\t\t' + JSON.stringify(identity.releaseName) + ',');
await replace(browserDialogs, '\t\t\tdetails,\n\t\t\t1\n\t\t);',
	'\t\t\tbrandedDetails,\n\t\t\t1\n\t\t);');
await replace('src/vs/workbench/electron-browser/parts/dialogs/dialog.contribution.ts',
	'await showAboutDialog(this.useCustomDialog ? this.browserImpl.value : this.nativeImpl.value, aboutDialogDetails, this.remoteAgentService);',
	'await showAboutDialog(this.browserImpl.value, aboutDialogDetails, this.remoteAgentService);');
const resourceAnchor = "// Images referenced from CSS or loaded dynamically\n\t'vs/workbench/browser/media/code-icon.svg',";
await replace('build/next/resources.ts', resourceAnchor,
	resourceAnchor + "\n\t'vs/workbench/browser/media/crystal-horizontal-dark.png',\n\t'vs/workbench/browser/media/crystal-vertical-dark.png',");
await replace('build/gulpfile.vscode.ts',
	"if (platform === 'win32') {\n\t\t\tpackageTasks.push(patchWin32DependenciesTask(destinationFolderName));",
	"// Crystal only brands its application executable and retains vendor signatures on bundled native dependencies.\n\t\tif (platform === 'win32' && product.applicationName !== 'crystal') {\n\t\t\tpackageTasks.push(patchWin32DependenciesTask(destinationFolderName));");
const installer = 'build/win32/code.iss';
await replace(installer,
	'AppPublisher=Microsoft Corporation\nAppPublisherURL=https://code.visualstudio.com/\nAppSupportURL=https://code.visualstudio.com/\nAppUpdatesURL=https://code.visualstudio.com/',
	'AppPublisher={#NameShort}');
await replace(installer, 'OutputBaseFilename=VSCodeSetup', 'OutputBaseFilename=CrystalSetup');
await replace(installer, 'WizardStyle=modern', 'WizardStyle=modern\nDisableWelcomePage=no');

for (const [asset, destination] of [
	['crystal.ico', 'resources/win32/code.ico'],
	['crystal.ico', 'resources/server/favicon.ico'],
	['crystal-symbol.svg', 'src/vs/workbench/browser/media/code-icon.svg'],
	['crystal-horizontal-dark.png', 'src/vs/workbench/browser/media/crystal-horizontal-dark.png'],
	['crystal-vertical-dark.png', 'src/vs/workbench/browser/media/crystal-vertical-dark.png'],
]) {
	await copyFile(join(directory, asset), join(stage, destination));
}
execFileSync(process.execPath, [join(directory, 'export.mjs'), stage, '--stage-installer'], { stdio: 'inherit' });
console.log('Crystal resources are staged in ' + stage);
