# M8 · Embedded development

The user closed M7 for private evaluation at b8f6cfa. Preserve c-9 and RC1. Windows x64 audit found no arduino-cli on PATH or in common standalone locations. An existing Arduino15 tree contains AVR and Espressif packages. Keep it untouched.

Use the [official CLI](https://docs.arduino.cc/arduino-cli/installation/) with argument arrays, bounded output and [isolated directories](https://docs.arduino.cc/arduino-cli/configuration/). Prefer a compatible installed CLI, otherwise verify the official Windows archive against its pinned release digest. Use [Espressif stable packages](https://docs.espressif.com/projects/arduino-esp32/en/latest/installing.html) and official Arduino indexes. No IDE or system driver installer. CLI subprocesses keep installer, compiler and monitor lifetimes separate. Avoid a permanent gRPC daemon.

1. Verify discovery, downloads, toolchains, real Uno and ESP32 builds, library management and negative compile. Use disposable projects. Record device inventory without unique IDs.
2. Add a trusted local Embedded mode with native selectors and output, persistent per-project options, upload confirmation, bounded serial console and plot. Keep existing modes and the stock agent surfaces.
3. Extend Brain recognition and add a separate opt-in MCP connection. Require local review of agent builds, firmware proposals and serial disclosure. No upload or serial writes through MCP.
4. Run regression, isolated CLI, simulated serial and component checks. Publish a separate private portable candidate and sanitized report. Physical results require real authorized devices. Do not open visible windows or send model requests.
