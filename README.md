# QuickPreset

QuickPreset is a local-first photo editor built around a short workflow: open photos, choose a preset, fine-tune it, and export copies. Original files are never overwritten.

Native Mac and Windows prototypes share the same React interface. Photos and presets stay on the device, with no account or cloud upload required. Browser development remains available for standard JPEG, PNG, and WebP editing.

## Current status

Both desktop prototypes support standard-image editing and Canon CR2/CR3 decoding through LibRaw 0.22.3. They include native save dialogs, persistent personal presets, multi-photo editing, and batch export. The apps are unsigned personal-use prototypes, not installer-based production releases.

### Open the Windows prototype

Unzip `release/QuickPreset-Windows-x64-Prototype.zip`, keep the extracted files together, and double-click `QuickPreset.exe`. Normal use does not require Terminal, Python, Node.js, .NET, Homebrew, or a separate LibRaw installation.

The x64 app requires Windows 10/11 and Microsoft WebView2 Runtime. WebView2 is included with Windows 11 and is widely installed on Windows 10. If it is missing, the app shows an error and offers Microsoft's installation page. Windows SmartScreen may request confirmation because the prototype is unsigned.

The package includes `QuickPreset.exe`, `WebView2Loader.dll`, the standalone RAW decoder, web assets, and license notices. Personal presets are stored at `%LOCALAPPDATA%\QuickPreset\personal-presets.json`.

To rebuild on macOS or Windows with Node.js, npm, and Python 3:

```bash
npm install
python3 scripts/build_windows_preview.py
```

On Windows, use `python` if `python3` is not available. The build downloads a pinned project-local llvm-mingw compiler and verifies all dependency checksums. It creates:

- `release/QuickPreset-Windows-x64/QuickPreset.exe`
- `release/QuickPreset-Windows-x64-Prototype.zip`

### Open the Mac prototype

Unzip `release/QuickPreset-macOS-Prototype.zip` and double-click `QuickPreset.app`. Normal use does not require Terminal, Node.js, a development server, Homebrew, or a system-wide LibRaw installation.

The app is unsigned and requires macOS 11 or later and the system Python 3 runtime at `/usr/bin/python3`. macOS may ask for explicit approval before opening an unsigned app.

To rebuild it with Node.js, npm, and the macOS Swift and C++ command-line tools:

```bash
npm install
npm run package:preview
```

To build only the Mac native decoder:

```bash
/usr/bin/python3 scripts/build_raw_decoder.py
```

Quit either app normally to stop its loopback-only local helper.

## Implemented and tested

- Open JPEG, PNG, and WebP files through a native file picker or drag and drop
- Decode Canon CR2 and CR3 files at full resolution in the desktop apps with LibRaw 0.22.3, camera white balance, and sRGB output
- Use the same presets, adjustments, histogram, tone curve, and JPEG export workflow with decoded RAW pixels
- Use 16 built-in looks across Natural, Portrait, Wedding, Family, Baby & Child, Maternity, and Creative
- Search presets and filter by category or favorites
- Adjust preset amount, exposure, contrast, and saturation with stable preview layers that do not flash during slider edits
- Inspect a live RGB histogram calculated from the edited image
- Shape black point, shadows, midtones, highlights, and white point with a five-point RGB tone curve
- Drag curve points or use arrow keys, Shift for larger steps, Home/End, and reset
- Hold to compare with the original
- Open multiple photos with independent settings and a filmstrip
- Synchronize the active photo's settings, including its tone curve, to all loaded photos
- Export one full-resolution JPEG or a batch ZIP of edited JPEGs through native desktop save dialogs
- Create, rename, categorize, favorite, and delete personal presets with tone curves included
- Keep personal presets across application restarts
- Import and export versioned QuickPreset JSON presets
- Copy and import offline `QP1.` share codes
- Import basic Adobe XMP adjustments with warnings for unsupported controls
- Import real 3D CUBE LUTs with trilinear color processing
- Use keyboard shortcuts and reduced-motion-aware transitions

## Current limitations

- CR2/CR3 decoding requires a desktop app. Browser RAW decoding is not implemented.
- Canon EOS M50 CR3 and Canon EOS 6D/60D CR2 samples are tested on macOS. Windows CI run [46700030218](https://github.com/WestSen2/quickpreset/actions/runs/46700030218) passed real EOS M50 CR3 and EOS 6D CR2 decoding through the Windows CLI and loopback API. Other cameras, firmware versions, CRAW, Dual Pixel RAW, and compression modes need individual verification. Fuji RAF and Sony ARW support is not claimed without samples.
- Cross-compilation and API tests do not prove physical Windows GUI behavior. Native WebView2 interaction, file dialogs, preset restart persistence, and SmartScreen still need a manual check on the user's Windows machine.
- Decoding uses camera white balance and sRGB. It does not promise exact in-camera JPEG color, tone, lens correction, noise reduction, or picture-style parity.
- RAW decoding is memory-intensive because source RAW, decoded pixels, PNG, browser image, and canvas buffers can coexist. The 150 MB input and 120 MP decoder limits are safeguards, not a substitute for tiled memory management.
- Original RAW files are never modified. Edits are rendered to new JPEG files.
- XMP import covers core exposure, contrast, and saturation controls only; ignored advanced controls are reported.
- LUT processing is CPU-only. LUT previews are capped at 1400 px, while exports use full resolution.
- The tone curve is a five-point RGB curve, not Adobe's full per-channel and parametric curve toolset.
- The prototype has no crop/rotate, edit history, advanced color management, cloud sharing, or non-destructive project files.
- Both packages are unsigned. There is no installer, code signing, auto-update mechanism, or physical Windows GUI verification yet.
- Large-set memory management and production GPU/tiled rendering remain future work.

## Development

Requirements:

- Node.js 22 or a compatible current LTS release
- npm
- Python 3 for native dependency builds and verification
- For Mac packaging: `/usr/bin/python3`, `swiftc`, `clang++`, and `make` from Xcode Command Line Tools
- For Windows packaging: the script downloads its pinned project-local compiler; no system compiler installation is required
- For the future Tauri production build: Rust and the platform prerequisites from the [Tauri guide](https://v2.tauri.app/start/prerequisites/)

```bash
npm install
npm run dev
```

The Vite development server listens on port 3000. Additional CLI host and port arguments are forwarded to Vite.

```bash
npm run build
npm run lint
npm run test:native
```

Run the browser integration suite:

```bash
npx playwright install chromium
npm run test:e2e
```

The 10 tests cover JPEG editing and changed export pixels, stable preview layers during real pointer dragging, RGB histogram and tone-curve behavior, personal preset workflows and persistence, XMP warnings, CUBE rendering and export, share codes, multi-photo synchronization and ZIP export, the explicit browser RAW limitation, keyboard controls, reduced motion, console errors, and missing responses. If `fixtures/canon/canon_eos_m50_02.cr3` exists, the suite uses that real sample to check the browser limitation; otherwise it uses a synthetic unsupported-file input. Private camera samples remain ignored.

Run the Mac decoder and loopback API tests:

```bash
/usr/bin/python3 scripts/build_raw_decoder.py
/usr/bin/python3 scripts/test_raw_decoder.py
/usr/bin/python3 scripts/test_macos_lifecycle.py
```

The six tests cover PPM/PNG conversion, malformed data, corrupt RAW rejection, decoder/API safeguards, all available Canon samples, and real CR3 decoding through the local endpoint. The Canon sample test skips files that are not present locally. The lifecycle test verifies orphaned-helper and loopback-port shutdown.

Build the Windows package and run its runtime tests on a Windows host:

```bash
python3 scripts/build_windows_preview.py
python3 scripts/test_windows_runtime.py
```

The runtime test must run on Windows. It downloads and checksum-verifies public Canon EOS 6D CR2 and EOS M50 CR3 samples, validates exact binary PPM output, checks full-resolution PNG/API metadata, and exercises corrupt input, origin rejection, traversal protection, and request size limits. `.github/workflows/windows.yml` performs this gate on `windows-latest` and uploads the ZIP as a workflow artifact. It does not claim to test the interactive GUI.

The Tauri scaffold is available for production development after installing its native prerequisites:

```bash
npm run tauri dev
```

## Project structure

```text
src/
  components/       Interface controls and dialogs
  lib/              Preset math, image processing, and preset I/O
  types/            Shared editor and native bridge types
  App.tsx           Editor workspace and interaction state
  App.css           Workspace layout and component styling
  index.css         Design tokens, accessibility, and global defaults
native/macos/       Swift/WebKit native application shell
native/windows/     C++/WebView2 shell and Winsock loopback server
native/raw/         Shared LibRaw decoder, CLI, PNG encoder, and codec test
scripts/            Native builds, packaging, lifecycle, and runtime tests
src-tauri/          Cross-platform production shell scaffold
tests/              Browser integration tests and small public fixtures
docs/               Product, architecture, parity, motion, and RAW plans
.github/workflows/  Real Windows decoder and loopback API verification
```

The current preview uses CSS filters for lightweight rendering and SVG component transfer for the five-point RGB tone curve. Preview layers remain stable while adjustment values change. Export uses explicit CPU pixel processing so WebKit applies the same brightness, contrast, saturation, sepia, hue, and curve adjustments to the saved JPEG. CUBE LUT processing also runs on the CPU. The production engine will move to GPU preview rendering and tiled export while expanding the native RAW support matrix.

## Documentation

- [Product plan](docs/PRODUCT_PLAN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Evoto feature mapping and verification](docs/EVOTO_PARITY.md)
- [Motion and interaction standard](docs/MOTION.md)
- [RAW implementation, format concerns, and sample checklist](docs/RAW_SUPPORT.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## Repository visibility and license

The source is publicly readable so others can follow the project. QuickPreset is currently a personal-use project, and no public production release is promised yet. No open-source license has been selected for QuickPreset itself, so default copyright rules apply until one is added. Bundled third-party components retain their own licenses.

## Main dependencies

React, TypeScript, Vite, Motion, Radix UI, Lucide icons, Manrope, fflate, LibRaw, Swift/WebKit, and the Tauri production scaffold. The initial component foundation was generated from the Kimi webapp scaffold and reduced to the components used by this project.
