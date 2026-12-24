// Applied inside Code OSS Layout.initLayout on the pinned RC1 desktop workbench.
// Use workspace runtime state, not profile settings. Keep native Zen Mode in control.
{
  const keys = accessor.get(IContextKeyService);
  const watched = new Set(['crystal.vibeMode', 'activeViewlet', 'inZenMode']);
  let compact = false;
  const sync = () => {
    if (!this.workbenchGrid || keys.getContextKeyValue('inZenMode')) return;
    const active = keys.getContextKeyValue('activeViewlet');
    const chat = !!keys.getContextKeyValue('crystal.vibeMode') &&
      (!active || active === 'workbench.view.extension.crystal-vibe');
    if (compact === chat) return;
    compact = chat;
    this.setActivityBarHidden(chat || this.stateModel.isActivityBarHidden());
    this.setStatusBarHidden(chat || !this.configurationService.getValue('workbench.statusBar.visible'));
  };
  this._register(keys.onDidChangeContext(event => {
    if (event.affectsSome(watched)) queueMicrotask(sync);
  }));
}
