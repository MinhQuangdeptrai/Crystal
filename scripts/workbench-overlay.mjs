import assert from 'node:assert/strict';
import vm from 'node:vm';

function replaceUnique(source, pattern, replacer, label) {
  const matches = [...source.matchAll(pattern)];
  assert.equal(matches.length, 1, `Expected exactly 1 match for ${label}, got ${matches.length}`);
  const match = matches[0];
  const replacement = typeof replacer === 'function'
    ? replacer(match)
    : replacer.replace(/\$(\d+)/g, (_, idx) => match[Number(idx)] ?? '');
  return source.slice(0, match.index) + replacement + source.slice(match.index + match[0].length);
}

export function patchWorkbenchBundle(code, layoutScript, trustScript) {
  let out = code;
  const initEntry = 'this.initLayoutState(accessor.get(ILifecycleService), accessor.get(IFileService));';
  out = replaceUnique(
    out,
    new RegExp(initEntry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'),
    () => [initEntry, layoutScript, trustScript].join('\n').replaceAll('\r\n', '\n'),
    'Layout.initLayoutState call',
  );
  out = replaceUnique(
    out,
    /(\[WORKSPACE_TRUST_BANNER\]:\s*\{\s*type:\s*"string",\s*default:\s*)"untilDismissed"/g,
    '$1"never"',
    'WORKSPACE_TRUST_BANNER default',
  );
  out = replaceUnique(
    out,
    /LayoutStateKeys\.SIDEBAR_SIZE\.defaultValue\s*=\s*Math\.min\(300,\s*mainContainerDimension\.width\s*\/\s*4\);/g,
    'LayoutStateKeys.SIDEBAR_SIZE.defaultValue = Math.min(264, mainContainerDimension.width / 4);',
    'SIDEBAR_SIZE defaultValue',
  );
  out = replaceUnique(
    out,
    /(this\.setInitializationValue\(LayoutStateKeys\.SIDEBAR_SIZE,\s*Math\.min\()300(,\s*[A-Za-z0-9_$]+\.mainContainerDimension\.width\s*\/\s*4\)\);)/g,
    (m) => m[1] + '264' + m[2],
    'SIDEBAR_SIZE initialization bound',
  );
  out = replaceUnique(
    out,
    /"default":\s*isWeb\s*\?\s*"compact"\s*:\s*"classic"/g,
    '"default": isWeb ? "compact" : "toggle"',
    'menuBarVisibility default',
  );
  // Relocate the entire native Explorer container (including contributed views) to AuxiliaryBar.
  const explorerMarker = 'new SyncDescriptor(ExplorerViewPaneContainer),';
  const start = out.indexOf(explorerMarker);
  const endMarker = '}, 0 /* Sidebar */, { isDefault: true });';
  const stop = out.indexOf(endMarker, start);
  assert.ok(start >= 0 && stop > start && stop - start < 800, 'Expected pinned Explorer registration');
  assert.equal(out.indexOf(explorerMarker, start + 1), -1, 'Expected unique Explorer registration');
  out = out.slice(0, start) + out.slice(start, stop) + '}, 2 /* AuxiliaryBar */);' + out.slice(stop + endMarker.length);
  return out;
}

export function patchSessionsBundle(code) {
  return replaceUnique(
    code,
    /const\s+([A-Za-z0-9_$]+)\s*=\s*this\.sessionsManagementService\.getSessionTypesForFolder\(folderUri\)\.find\(\(type\)\s*=>\s*\(!providerId\s*\|\|\s*type\.providerId\s*===\s*providerId\)\s*&&\s*this\._isProviderAllowed\(type\.providerId\)\);/g,
    (m) =>
      `const crystalEligibleTypes = this.sessionsManagementService.getSessionTypesForFolder(folderUri).filter((type) => (!providerId || type.providerId === providerId) && this._isProviderAllowed(type.providerId));\n    const ${m[1]} = crystalEligibleTypes.find(t => t.providerId === "local-agent-host" && t.sessionType.id === "jcode") ?? crystalEligibleTypes[0];`,
    'sessions fallback picker',
  );
}

export function patchProgressStylesheet(css, svgBase64) {
  assert.ok(css.includes('.chat-working-logo-face') && css.includes('.chat-working-logo-atlas'));
  return css + `
.chat-working-progress > .chat-progress-icon > .chat-working-logo {
  background: center / contain no-repeat url("data:image/svg+xml;base64,${svgBase64}");
}
.chat-working-progress > .chat-progress-icon > .chat-working-logo > * { display: none !important; }
`;
}

export function patchAgentHostMain(code) {
  return replaceUnique(
    code,
    /providerService\.registerProvider\(instantiationService\.createInstance\(CopilotAgent,\s*hostLaunchKind\s*===\s*"vscode_main_process"(?:\s*\/\*\s*VSCodeMainProcess\s*\*\/)?\)\);/g,
    (match) => `${match[0]}
    if (hostLaunchKind === "vscode_main_process") {
      const providerPath = nodeRequire("node:url").fileURLToPath(new URL("../../../../../extensions/crystal-foundation/jcode/agents-provider.cjs", import.meta.url));
      const { createProvider } = nodeRequire(providerPath);
      providerService.registerProvider(createProvider({
        Emitter,
        observableValue,
        resolveAgentChatContext,
        userDataPath: environmentService.userDataPath,
        URI,
        isFolderTrusted(dirUri) {
          const trust = agentConfigurationService.getRootValue(platformRootSchema, AgentHostWorkspaceTrustConfigKey);
          if (!trust) return false; if (trust.enabled === false) return true;
          if (!dirUri || !Array.isArray(trust.trustedUris)) return false;
          const fsMod = nodeRequire("node:fs");
          const pathMod = nodeRequire("node:path");
          const norm = (p) => {
            let resolved = p;
            try { resolved = fsMod.realpathSync.native(p); } catch {}
            return process.platform === "win32" ? pathMod.resolve(resolved).toLowerCase() : pathMod.resolve(resolved);
          };
          const target = norm(typeof dirUri === "string" ? URI.parse(dirUri).fsPath : dirUri.fsPath);
          return trust.trustedUris.some((raw) => {
            try {
              const parsed = URI.parse(raw);
              if (parsed.scheme !== "file") return false;
              const root = norm(parsed.fsPath);
              const rel = pathMod.relative(root, target);
              return rel === "" || (!rel.startsWith("..") && !pathMod.isAbsolute(rel));
            } catch { return false; }
          });
        },
        createEditTracker(location, getOwner) {
          return instantiationService.createInstance(FileEditTracker, location, getOwner, "jcode", void 0);
        }
      }));
    }`,
    'AgentHost CopilotAgent registration',
  );
}

export function assertValidJsSyntax(code, filename) {
  // Check syntax without executing; strips nothing except checking ESM vs script gracefully.
  try {
    new vm.Script(code, { filename });
  } catch (err) {
    if (!/Cannot use import statement|Unexpected token 'export'/i.test(err.message)) throw err;
  }
}
