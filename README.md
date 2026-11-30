# QuickPreset

QuickPreset is a local-first photo editor built around a short workflow: open photos, choose a preset, fine-tune it, and export copies. Original files are never overwritten.

The desktop app comes first. The current prototype runs in a native macOS window, and the same React interface can later be adapted for Windows and the web. Photos and presets stay on the device, with no account or cloud upload required.

## Current status

The Mac desktop prototype supports standard-image editing and initial Canon CR2/CR3 decoding through LibRaw 0.22.3. It includes native open/save dialogs, persistent personal presets, multi-photo editing, and batch export. Browser and Windows RAW decoding are not implemented. The app is not a signed production release.

### Open the Mac prototype

Download or build `release/QuickPreset-macOS-Prototype.zip`, unzip it, and double-click `QuickPreset.app`. Normal use does not require Terminal, Node.js, a development server, Homebrew, or a system-wide LibRaw installation.

The app is unsigned and requires macOS 11 or later and the system Python 3 runtime at `/usr/bin/python3`. macOS may ask for explicit approval before opening an unsigned app. This is a personal-use prototype, not an installer-based public release.

To rebuild it on a development machine with Node.js, npm, and the macOS Swift and C++ command-line tools:

```bash
npm install
npm run package:preview
```

The packaging command builds the pinned LibRaw decoder before creating:

- `release/QuickPreset.app`
- `release/QuickPreset-macOS-Prototype.zip`

To build only the native decoder:

```bash
/usr/bin/python3 scripts/build_raw_decoder.py
```

Quit the app normally to stop its loopback-only local helper.

## Implemented and tested

- Open JPEG, PNG, and WebP files through a native file picker or drag and drop
- Decode Canon CR2 and CR3 files at full resolution in the Mac app with LibRaw 0.22.3, camera white balance, and sRGB output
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
- Export one full-resolution JPEG or a batch ZIP of edited JPEGs
- Create, rename, categorize, favorite, and delete personal presets with tone curves included
- Keep personal presets across application restarts
- Import and export versioned QuickPreset JSON presets
- Copy and import offline `QP1.` share codes
- Import basic Adobe XMP adjustments with warnings for unsupported controls
- Import real 3D CUBE LUTs with trilinear color processing
- Use keyboard shortcuts and reduced-motion-aware transitions

## Current limitations

- CR2/CR3 decoding is available only in the Mac desktop app. Browser and Windows RAW decoding are not implemented.
- Canon EOS M50 CR3 and Canon EOS 6D/60D CR2 samples are tested. Other cameras, firmware versions, CRAW, Dual Pixel RAW, and compression modes need individual verification. Fuji RAF and Sony ARW support is not claimed without samples.
- Decoding uses camera white balance and sRGB. It does not promise exact in-camera JPEG color, tone, lens correction, noise reduction, or picture-style parity.
- RAW decoding is memory-intensive because the source RAW, full-resolution PPM, PNG, browser image, and canvas buffers can coexist. The 150 MB input and 120 MP decoder limits are safeguards, not a substitute for tiled memory management.
- Original RAW files are never modified. Edits are rendered to new JPEG files.
- XMP import covers core exposure, contrast, and saturation controls only; ignored advanced controls are reported.
- LUT processing is CPU-only. LUT previews are capped at 1400 px, while exports use full resolution.
- The tone curve is a five-point RGB curve, not Adobe's full per-channel and parametric curve toolset.
- The prototype has no crop/rotate, edit history, advanced color management, cloud sharing, or non-destructive project files.
- The packaged app is Mac-only and unsigned. There is no installer, code signing, auto-update mechanism, or Windows build yet.
- Large-set memory management and production GPU/tiled rendering remain future work.

## Development

Requirements:

- Node.js 22 or a compatible current LTS release
- npm
- For Mac packaging and RAW decoding: `/usr/bin/python3`, `swiftc`, `clang++`, and `make` from Xcode Command Line Tools
- For the future Tauri production build: Rust and the platform prerequisites from the [Tauri guide](https://v2.tauri.app/start/prerequisites/)

```bash
npm install
npm run dev
```

The Vite development server listens on port 3000. Additional CLI host and port arguments are forwarded to Vite.

```bash
npm run build
npm run lint
```

Run the browser integration suite:

```bash
npx playwright install chromium
npm run test:e2e
```

The 10 tests cover JPEG editing and changed export pixels, stable preview layers during real pointer dragging, RGB histogram and tone-curve behavior, personal preset workflows and persistence, XMP warnings, CUBE rendering and export, share codes, multi-photo synchronization and ZIP export, the explicit browser RAW limitation, keyboard controls, reduced motion, console errors, and missing responses. If `fixtures/canon/canon_eos_m50_02.cr3` exists, the suite uses that real sample to check the browser limitation; otherwise it uses a synthetic unsupported-file input. Private camera samples remain ignored.

Run the native decoder and loopback API tests:

```bash
/usr/bin/python3 scripts/build_raw_decoder.py
/usr/bin/python3 scripts/test_raw_decoder.py
```

The six tests cover PPM/PNG conversion, malformed data, corrupt RAW rejection, decoder/API safeguards, all available Canon samples, and real CR3 decoding through the local endpoint. The Canon sample test skips files that are not present locally.

Verify the Mac helper's orphan cleanup:

```bash
/usr/bin/python3 scripts/test_macos_lifecycle.py
```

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
native/raw/         LibRaw full-resolution decoder adapter
scripts/            Decoder builds, Mac packaging, helper lifecycle, and tests
src-tauri/          Cross-platform production shell scaffold
tests/              Browser integration tests and small public fixtures
docs/               Product, architecture, parity, motion, and RAW plans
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
