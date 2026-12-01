# Architecture

## Current prototypes and production direction

The Mac prototype uses Swift/WebKit around the React and TypeScript interface, with a Python loopback helper and a bundled LibRaw decoder. The Windows x64 prototype uses a native C++17 WebView2 shell, an in-process Winsock loopback server, and the same LibRaw decoder linked directly into `QuickPreset.exe`. Normal Windows use requires neither Terminal, Python, Node.js, .NET, nor a separate LibRaw installation.

Tauri remains the intended production shell for macOS and Windows. Its Rust layer is the planned home for native file access, persistent settings, CPU-intensive decoding, and packaging. The interface and preset schema are shared so the later browser version can reuse them.

WebKit and WebView2 behavior can differ by platform. Windows and macOS rendering, file dialogs, RAW decoding, image export, and shutdown behavior must all be tested independently. Browser RAW decoding remains unimplemented.

## Prototype modules

### Interface

Owns workspace state, accessible controls, transitions, dialogs, drag and drop, comparison, filmstrip selection, synchronization, and user feedback. Controls operate on serializable `EditorSettings` and `Preset` objects rather than directly mutating source files.

CR2 and CR3 inputs are routed to the native decoder when either desktop bridge is available. The interface preserves the RAW filename and original byte size, displays decoding status, and loads the resulting full-resolution PNG into the same editor used by standard images. The browser path reports an explicit desktop-only RAW limitation.

### Preset schema and I/O

A preset stores a schema version, category, favorite state, adjustment recipe, optional five-point RGB tone curve, and optional 3D LUT. It does not contain the source photo. Versioning allows future migrations when controls or ranges change.

The I/O layer supports QuickPreset JSON, offline `QP1.` share codes, basic Adobe XMP mapping, and 3D CUBE files. XMP import reports advanced controls that it does not apply. CUBE data is sampled with trilinear interpolation. Custom tone curves survive preset reuse, synchronization, import/export, and application restart.

### Preview renderer

Standard adjustments use CSS filters. The tone curve uses SVG `feComponentTransfer`, and filmstrips use a separate curve filter for each photo. Preview keys depend only on image identity and preview type, not adjustment values, so slider edits update the existing photo layer instead of remounting it against a dark background.

CUBE LUTs are processed on the CPU, with preview resolution capped at 1400 px. The previous processed frame remains visible until its replacement is ready. This is sufficient for prototype validation but not for production-sized LUT batches.

The histogram samples the edited image into 64 RGB bins at a maximum analysis size of 320 px. The production renderer will evaluate the same settings through a GPU pipeline. Crossfading between intentionally different rendered frames remains appropriate, but ordinary slider updates must not recreate the photo layer or animate expensive filter and layout properties.

### Export renderer

Export uses Canvas 2D for source decode/encode and explicit CPU pixel processing for brightness, contrast, saturation, sepia, and hue rotation. This avoids a WebKit issue where Canvas filter state could affect the preview but be omitted from native JPEG export. A 256-entry lookup table applies the tone curve after basic adjustments and before LUT processing.

Single export writes a full-resolution JPEG. Batch export renders each loaded photo and packages named JPEGs into a ZIP. The Mac shell uses a WebKit message handler; the Windows shell exposes a Promise-based binding and `GetSaveFileNameW`. Both write through native save dialogs. Decoded RAW pixels use the same editor path, and originals are never modified.

### Mac application shell and helper

The Swift application owns a `WKWebView`, native open/save panels, native preset storage, and app termination. It injects stored presets into the page and receives preset updates through a WebKit message handler.

The Python helper serves only the bundled web assets over loopback and exposes `GET /api/raw-status` and `POST /api/decode-raw`. The decode endpoint checks the request origin, accepts at most 150 MB, applies a 120-second decoder timeout, and bounds decoded output. It returns PNG pixels with Base64-encoded JSON camera metadata in a response header. The helper shuts down when its parent application exits.

### Windows application shell and server

`native/windows/QuickPresetApp.cpp` creates a 1440 × 900 WebView2 window with a 960 × 640 minimum. It loads the bundled `WebView2Loader.dll`, provides clear missing-runtime guidance, opens the normal WebView2 file picker, handles native saves, and injects stored presets before application scripts execute.

`native/windows/loopback_server.cpp` binds Winsock only to `127.0.0.1` on port 0. It serves traversal-safe bundled assets with MIME types and exposes the same status and decode endpoints as Mac. It enforces exact loopback Origin validation when supplied, a 150 MB upload limit, network timeouts, a 120-second decode response timeout, 120 MP output, and PNG size checks. Request workers are joined during normal application shutdown.

The Windows decode path calls LibRaw directly on worker threads. `native/raw/png_encoder.cpp` uses streaming zlib compression and standards-compliant PNG chunks, so no Python conversion helper is needed. The standalone decoder EXE is also packaged for diagnostics and binary-stdin/stdout regression testing.

### Shared native RAW decoder

`native/raw/raw_decoder.cpp` contains the shared C++17 LibRaw 0.22.3 adapter. `native/raw/quickpreset_raw_decoder.cpp` provides the CLI used by Mac and Windows diagnostics. It reads RAW bytes from standard input, calls `open_buffer`, `unpack`, `dcraw_process`, and `dcraw_make_mem_image`, and writes full-resolution P6 PPM plus structured metadata. Windows switches stdin and stdout to binary mode to prevent text translation from corrupting pixels.

The decoder uses camera white balance, 8-bit RGB, and sRGB. It does not use half-size decoding or substitute an embedded preview. Corrupt input, unsupported pixel layouts, inconsistent output sizes, and images over 120 MP are rejected.

The Mac build uses `scripts/build_raw_decoder.py`. The Windows build uses `scripts/build_windows_raw_decoder.py`, pinned llvm-mingw, zlib 1.3.1, `LIBRAW_NODLL`, and static runtime linking. Windows objects are built in a separate source tree to avoid mixing them with Mac objects. Build dependencies remain under ignored `build/`.

Browser WASM decoding is a separate, unimplemented project. Fuji and Sony files must not be added to the support contract until representative samples pass this same pipeline.

References:

- [Tauri architecture](https://v2.tauri.app/concept/architecture/)
- [Tauri Vite setup](https://v2.tauri.app/start/frontend/vite/)
- [LibRaw supported cameras](https://www.libraw.org/supported-cameras)

## Local data

Photos remain local. Personal presets are stored atomically at `~/Library/Application Support/QuickPreset/personal-presets.json` on Mac and `%LOCALAPPDATA%\QuickPreset\personal-presets.json` on Windows. Browser development uses `localStorage` as a fallback. Native data takes precedence when the bridge is available.

Test RAW/JPEG pairs stay in the ignored `fixtures/` directory by default. Only small synthetic fixtures needed by automated tests belong in `tests/fixtures/`. Windows CI downloads public Canon samples at run time and verifies their checksums without committing the photos.

## Security and privacy

- Use native scoped file access rather than broad filesystem permission.
- Bind helpers only to loopback and shut them down with the app.
- Restrict decoder requests by origin, input size, execution time, pixel count, and output size.
- Treat metadata, LUTs, presets, and decoder input as untrusted.
- Do not overwrite source files.
- Do not silently upload photos or presets.
- Keep dependency and native decoder updates visible in support documentation and bundled notices.
- Add content security policy restrictions and signed packaging before public distribution.

## Production build prerequisites

Tauri requires Rust and the platform prerequisites in the official guide. The current unsigned Swift/WebKit and C++/WebView2 prototypes are validation artifacts, not the final cross-platform installer architecture. WebView2 Runtime is the only permitted Windows system dependency; a development rebuild also needs Node.js, npm, and Python 3.
