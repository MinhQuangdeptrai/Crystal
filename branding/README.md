# Crystal branding

The approved attachments supplied the geometric C, the two wordmark compositions, and the tagline. The vector master uses the three proportional facets from the standalone reference. The letter outlines come from the approved horizontal and vertical references, with clean sans-serif outlines for the tagline. The references' dark presentation background is applied separately in the dark PNG exports. Presentation marks and captions outside the logo lockups were excluded.

| Master | Use |
| --- | --- |
| [crystal-symbol.svg](crystal-symbol.svg) | Standalone geometric C. [crystal.ico](crystal.ico) carries the same symbol at 16, 24, 32, 48, 64, 128, and 256 px for the executable, shell, and favicon. |
| [crystal-horizontal.svg](crystal-horizontal.svg) | Wide lockup for About and installer artwork. |
| [crystal-vertical.svg](crystal-vertical.svg) | Stacked lockup and tagline for the Welcome header. |

Each master has a transparent PNG export. The About and Welcome views use the respective dark PNGs for consistent wordmark contrast across workbench themes. The [native-size icon comparison](../evidence/m1/icon-grid.png) shows all seven frames at their intended resolution.

The [Crystal activity bar mask](../extensions/crystal-foundation/crystal.svg) uses the outer path of the standalone symbol. The workbench supplies its monochrome theme color.

[export.mjs](export.mjs) renders the masters with the canvas dependency already pinned by Code - OSS. Its installer mode writes the 14 DPI-specific Inno bitmaps and two Windows tile sizes to the M1 staging checkout. [apply.mjs](apply.mjs) maps the resources to the pinned build, sets the Crystal product identity, and adjusts the two existing workbench surfaces. The isolated M0 checkout stays pristine. The overlay preserves upstream copyright and license notices.

From the repository root, after the frozen Code - OSS install:

~~~powershell
node branding/export.mjs
node branding/apply.mjs
~~~

The two vendor extensions keep their official UI and resources. Crystal's file version and extension API version follow the pinned Code - OSS build, and the About surface shows the Crystal release name separately.

[build.ps1](build.ps1) reproduces the pinned Windows package and user installer. See [M1 verification](../M1_REPORT.md) for the exact modes, packaged executable, and screenshots.
