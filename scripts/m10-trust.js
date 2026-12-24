// Code OSS desktop command. Never accept a path from a command caller or webview.
// The user grants trust by confirming this specific folder in the picker.
this._register(CommandsRegistry.registerCommand('crystal.pickTrustedProject', async (services, purpose) => {
  const dialog = services.get(IFileDialogService);
  const trust = services.get(IWorkspaceTrustManagementService);
  const files = services.get(IFileService);
  const selected = await dialog.showOpenDialog({
    title: 'Trust this project and its subfolders to run code in Crystal',
    openLabel: purpose === 'select' ? 'Select and Trust' : 'Open and Trust',
    canSelectFolders: true, canSelectFiles: false, canSelectMany: false,
    availableFileSystems: ['file']
  });
  if (!selected?.length) return;
  const folder = selected[0];
  if (selected.length !== 1 || folder.scheme !== 'file' || folder.authority ||
      !/^\/[a-z]:\/[^/]/i.test(folder.path) || folder.query || folder.fragment ||
      !(await files.stat(folder)).isDirectory) throw Error('Select one local project folder, not a drive.');
  await trust.workspaceTrustInitialized;
  if (!(await trust.getUriTrustInfo(folder)).trusted) await trust.setUrisTrust([folder], true);
  if (!(await trust.getUriTrustInfo(folder)).trusted) throw Error('Project trust was not saved.');
  return folder.fsPath;
}));
