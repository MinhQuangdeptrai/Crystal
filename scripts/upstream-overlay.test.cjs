'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

test('crystal-upstream.patch applies cleanly to pinned upstream/code-oss', () => {
  const patch = path.resolve(__dirname, '../patches/code-oss-1.151.1/crystal-upstream.patch');
  execFileSync('git', ['-C', path.resolve(__dirname, '../upstream/code-oss'), 'apply', '--check', patch], {
    windowsHide: true,
  });
});

test('workbench-overlay.mjs handles renamed minified identifiers and rejects missing/duplicate markers', async () => {
  const mod = await import(pathToFileURL(path.resolve(__dirname, 'workbench-overlay.mjs')).href);
  const sampleWorkbench = [
    'this.initLayoutState(accessor.get(ILifecycleService), accessor.get(IFileService));',
    '[WORKSPACE_TRUST_BANNER]: { type: "string", default: "untilDismissed" }',
    'LayoutStateKeys.SIDEBAR_SIZE.defaultValue = Math.min(300, mainContainerDimension.width / 4);',
    'this.setInitializationValue(LayoutStateKeys.SIDEBAR_SIZE, Math.min(300, cfgRenamed99.mainContainerDimension.width / 4));',
    '"default": isWeb ? "compact" : "classic"',
    'new SyncDescriptor(ExplorerViewPaneContainer), order: 0 }, 0 /* Sidebar */, { isDefault: true });',
  ].join('\n');
  const patchedWb = mod.patchWorkbenchBundle(sampleWorkbench, '// layout', '// trust');
  assert.ok(patchedWb.includes('default: "never"'));
  assert.ok(patchedWb.includes('Math.min(264, mainContainerDimension.width / 4)'));
  assert.ok(patchedWb.includes('Math.min(264, cfgRenamed99.mainContainerDimension.width / 4)'));
  assert.ok(patchedWb.includes('"default": isWeb ? "compact" : "toggle"'));
  assert.ok(patchedWb.includes('}, 2 /* AuxiliaryBar */);'));
  assert.throws(() => mod.patchWorkbenchBundle(sampleWorkbench + sampleWorkbench, '// l', '// t'));

  const sampleSessions =
    'const pickRenamed7 = this.sessionsManagementService.getSessionTypesForFolder(folderUri).find((type) => (!providerId || type.providerId === providerId) && this._isProviderAllowed(type.providerId));';
  const patchedSess = mod.patchSessionsBundle(sampleSessions);
  assert.ok(patchedSess.includes('const pickRenamed7 = crystalEligibleTypes.find('));
  assert.ok(patchedSess.includes('t.sessionType.id === "jcode"'));

  const sampleHost =
    'providerService.registerProvider(instantiationService.createInstance(CopilotAgent, hostLaunchKind === "vscode_main_process" /* VSCodeMainProcess */));';
  const patchedHost = mod.patchAgentHostMain(sampleHost);
  assert.ok(patchedHost.includes('agents-provider.cjs'));
  assert.throws(() => mod.patchAgentHostMain('missing marker'));
});
