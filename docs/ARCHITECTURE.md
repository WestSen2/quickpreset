# Architecture

## Current prototype and production direction

The current prototype uses a Swift/WebKit macOS application around the React and TypeScript interface. A small Python helper serves the production web assets on a loopback-only local port. The native shell provides open/save panels, application-local preset persistence, window lifecycle management, and access to the bundled LibRaw decoder. Normal use requires neither Terminal nor Node.js.

Tauri remains the intended production shell for macOS and Windows. Its Rust layer is the planned home for native file access, persistent settings, CPU-intensive decoding, and packaging. The interface and preset schema are shared so the later browser version can reuse them.

Tauri and WebKit behavior can differ by platform. Windows and macOS rendering, file dialogs, RAW decoding, image export, and shutdown behavior must all be tested independently. The current LibRaw integration does not implement Windows or browser RAW support.

## Prototype modules

### Interface

Owns workspace state, accessible controls, transitions, dialogs, drag and drop, comparison, filmstrip selection, synchronization, and user feedback. Controls operate on serializable `EditorSettings` and `Preset` objects rather than directly mutating source files.

CR2 and CR3 inputs are routed to the native decoder only when the Mac endpoint is available. The interface preserves the RAW filename and original byte size, displays decoding status, and loads the resulting full-resolution PNG into the same editor used by standard images. The browser path reports an explicit Mac-only RAW limitation.

### Preset schema and I/O

A preset stores a schema version, category, favorite state, adjustment recipe, optional five-point RGB tone curve, and optional 3D LUT. It does not contain the source photo. Versioning allows future migrations when controls or ranges change.

The I/O layer supports QuickPreset JSON, offline `QP1.` share codes, basic Adobe XMP mapping, and 3D CUBE files. XMP import reports advanced controls that it does not apply. CUBE data is sampled with trilinear interpolation. Custom tone curves survive preset reuse, synchronization, import/export, and application restart.

### Preview renderer

Standard adjustments use CSS filters. The tone curve uses SVG `feComponentTransfer`, and filmstrips use a separate curve filter for each photo. Preview keys depend only on image identity and preview type, not adjustment values, so slider edits update the existing photo layer instead of remounting it against a dark background.

CUBE LUTs are processed on the CPU, with preview resolution capped at 1400 px. The previous processed frame remains visible until its replacement is ready. This is sufficient for prototype validation but not for production-sized LUT batches.

The histogram samples the edited image into 64 RGB bins at a maximum analysis size of 320 px. The production renderer will evaluate the same settings through a GPU pipeline. Crossfading between intentionally different rendered frames remains appropriate, but ordinary slider updates must not recreate the photo layer or animate expensive filter and layout properties.

### Export renderer

Export uses Canvas 2D for source decode/encode and explicit CPU pixel processing for brightness, contrast, saturation, sepia, and hue rotation. This avoids a WebKit issue where Canvas filter state could affect the preview but be omitted from native JPEG export. A 256-entry lookup table applies the tone curve after basic adjustments and before LUT processing.

Single export writes a full-resolution JPEG. Batch export renders each loaded photo and packages named JPEGs into a ZIP. Decoded RAW pixels use this same path, so adjustments and full-resolution JPEG export work without modifying the source RAW. Browser tests verify dimensions, changed output pixels, stable preview layers during pointer dragging, and tone-curve export changes. Native Canon testing separately verifies a 6024 × 4020 CR3 export and changed pixels relative to the unedited LibRaw decode. The production path will render in tiles, enforce tighter memory limits, apply orientation once, and use a shared color-managed parameter implementation.

### Native application shell and helper

The Swift application owns a `WKWebView`, native open/save panels, native preset storage, and app termination. It injects stored presets into the page and receives preset updates through a WebKit message handler.

The Python helper serves only the bundled web assets over loopback and exposes `GET /api/raw-status` and `POST /api/decode-raw`. The decode endpoint checks the request origin, accepts at most 150 MB, applies a 120-second decoder timeout, and bounds decoded output. It returns PNG pixels with Base64-encoded JSON camera metadata in a response header. The helper shuts down when its parent application exits. A lifecycle test starts an orphaned helper and confirms that both the process and its loopback port close.

### Native RAW decoder

`native/raw/quickpreset_raw_decoder.cpp` is a small C++17 adapter around a project-local static LibRaw 0.22.3 build. `scripts/build_raw_decoder.py` downloads the pinned release, verifies its SHA-256, and builds it without Homebrew or system installation.

The decoder reads RAW bytes from standard input and calls `open_buffer`, `unpack`, `dcraw_process`, and `dcraw_make_mem_image`. It uses camera white balance, 8-bit RGB, and sRGB. It writes full-resolution P6 PPM to standard output and structured decoder/camera metadata to standard error. It does not use half-size decoding or substitute an embedded preview.

`scripts/raw_image_codec.py` performs strict P6 parsing and dependency-free PNG encoding with the system Python runtime. Corrupt input, unsupported pixel layouts, inconsistent output sizes, and images over 120 MP are rejected. The first version keeps several full-resolution representations in memory at once, including RAW, PPM, PNG, browser image, and canvas buffers. Tiled or streaming decode is future production work.

Windows decoder packaging and a browser WASM decoder are separate, unimplemented projects. Fuji and Sony files must not be added to the support contract until representative samples pass this same pipeline.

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
- Restrict decoder requests by origin, input size, execution time, pixel count, and output size.
- Treat metadata, LUTs, presets, and decoder input as untrusted.
- Do not overwrite source files.
- Do not silently upload photos or presets.
- Keep dependency and native decoder updates visible in support documentation and bundled notices.
- Add content security policy restrictions and signed packaging before public distribution.

## Production build prerequisites

Tauri requires Rust and the platform prerequisites in the official guide. Windows also needs Microsoft C++ build tools and WebView2. The current unsigned Swift/WebKit prototype is a validation artifact, not the final cross-platform installer architecture.
