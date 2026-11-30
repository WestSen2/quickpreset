# Architecture

## Current prototype and production direction

The current prototype uses a Swift/WebKit macOS application around the React and TypeScript interface. A small Python helper serves the production web assets on a loopback-only local port. The native shell provides open/save panels, application-local preset persistence, and window lifecycle management. Normal use requires neither Terminal nor Node.js.

Tauri remains the intended production shell for macOS and Windows. Its Rust layer is the planned home for native file access, persistent settings, CPU-intensive decoding, and packaging. The interface and preset schema are shared so the later browser version can reuse them.

Tauri and WebKit behavior can differ by platform. Windows and macOS rendering, file dialogs, image export, and shutdown behavior must all be tested independently.

## Prototype modules

### Interface

Owns workspace state, accessible controls, transitions, dialogs, drag and drop, comparison, filmstrip selection, synchronization, and user feedback. Controls operate on serializable `EditorSettings` and `Preset` objects rather than directly mutating source files.

### Preset schema and I/O

A preset stores a schema version, category, favorite state, adjustment recipe, optional five-point RGB tone curve, and optional 3D LUT. It does not contain the source photo. Versioning allows future migrations when controls or ranges change.

The I/O layer supports QuickPreset JSON, offline `QP1.` share codes, basic Adobe XMP mapping, and 3D CUBE files. XMP import reports advanced controls that it does not apply. CUBE data is sampled with trilinear interpolation. Custom tone curves survive preset reuse, synchronization, import/export, and application restart.

### Preview renderer

Standard adjustments use CSS filters. The tone curve uses SVG `feComponentTransfer`, and filmstrips use a separate curve filter for each photo. Preview keys depend only on image identity and preview type, not adjustment values, so slider edits update the existing photo layer instead of remounting it against a dark background.

CUBE LUTs are processed on the CPU, with preview resolution capped at 1400 px. The previous processed frame remains visible until its replacement is ready. This is sufficient for prototype validation but not for production-sized LUT batches.

The histogram samples the edited image into 64 RGB bins at a maximum analysis size of 320 px. The production renderer will evaluate the same settings through a GPU pipeline. Crossfading between intentionally different rendered frames remains appropriate, but ordinary slider updates must not recreate the photo layer or animate expensive filter and layout properties.

### Export renderer

Export uses Canvas 2D for source decode/encode and explicit CPU pixel processing for brightness, contrast, saturation, sepia, and hue rotation. This avoids a WebKit issue where Canvas filter state could affect the preview but be omitted from native JPEG export. A 256-entry lookup table applies the tone curve after basic adjustments and before LUT processing.

Single export writes a full-resolution JPEG. Batch export renders each loaded photo and packages named JPEGs into a ZIP. Browser tests verify dimensions, changed output pixels, stable preview layers during pointer dragging, and tone-curve export changes. The production path will render in tiles, enforce memory limits, apply orientation once, and use a shared color-managed parameter implementation.

### Native application shell and helper

The Swift application owns a `WKWebView`, native open/save panels, native preset storage, and app termination. It injects stored presets into the page and receives preset updates through a WebKit message handler.

The Python helper serves only the bundled web assets over loopback. It shuts down when its parent application exits. A lifecycle test starts an orphaned helper and confirms that both the process and its loopback port close.

### Future native image adapter

A platform interface will expose open, decode, metadata, save, and cancel operations. Browser and Tauri implementations can differ while the interface remains shared. Native code must return structured errors for unsupported camera models and compression modes.

### Future RAW decoder

LibRaw is the leading candidate because its supported-camera list covers Canon, Fuji, Sony, Nikon, and many other manufacturers when built with the required features. Integration is not implemented. Decoder version and compile options are part of every support test because an extension alone does not establish support.

References:

- [Tauri architecture](https://v2.tauri.app/concept/architecture/)
- [Tauri Vite setup](https://v2.tauri.app/start/frontend/vite/)
- [LibRaw supported cameras](https://www.libraw.org/supported-cameras)

## Local data

Photos remain local. Personal presets are stored atomically at `~/Library/Application Support/QuickPreset/personal-presets.json` in the native Mac app. Browser development uses `localStorage` as a fallback. Native data takes precedence when the bridge is available, and updates are written on a serial queue that is drained during application termination.

Test RAW/JPEG pairs stay in the ignored `fixtures/` directory by default. Only small synthetic fixtures needed by automated tests belong in `tests/fixtures/`. Nothing personal should be committed to this public repository without explicit permission.

## Security and privacy

- Use native scoped file access rather than broad filesystem permission.
- Bind the helper only to loopback and shut it down with the app.
- Treat metadata, LUTs, presets, and decoder input as untrusted.
- Do not overwrite source files.
- Do not silently upload photos or presets.
- Keep dependency and native decoder updates visible in support documentation.
- Add content security policy restrictions and signed packaging before public distribution.

## Production build prerequisites

Tauri requires Rust and the platform prerequisites in the official guide. Windows also needs Microsoft C++ build tools and WebView2. The current unsigned Swift/WebKit prototype is a validation artifact, not the final cross-platform installer architecture.
