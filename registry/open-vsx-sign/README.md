# Open VSX signature adapter

The pinned workbench dynamically imports `@vscode/vsce-sign`. The Windows foundation overlay supplies this private adapter at that slot for Open VSX. It uses the package's existing yauzl module to read bounded ZIP entries. It verifies the raw VSIX bytes through Node's Ed25519 verification API and retrieves the registry key over HTTPS from Open VSX's fixed public-key endpoint. The signature format and registry lookup follow the Open VSX CLI's documented verification path. There is no acceptance fallback if the signature or key is unavailable.

The adapter is scoped to open-vsx.org and is not a verifier for Microsoft Marketplace or other registries. Review the dependency slot and registry verification contract on every upstream upgrade. [Open VSX CLI verification](https://github.com/eclipse-openvsx/openvsx/blob/main/cli/README.md)
