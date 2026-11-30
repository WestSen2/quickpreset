# Architecture

## Direction

QuickPreset uses a Tauri desktop shell around a React and TypeScript interface. Rust handles native file access, persistent storage, and CPU-intensive decoding. The interface and preset schema remain reusable by the later browser version.

Tauri uses the system WebView, so Windows and macOS rendering behavior must both be tested. The current scaffold follows the official Tauri Vite configuration and uses a fixed development URL on port 3000.

## Modules

### Interface

Owns workspace state, accessible controls, transitions, dialogs, drag and drop, comparison, and user feedback. Controls operate on a serializable `EditorSettings` object rather than directly mutating image pixels.

### Preset schema

A preset stores a schema version and adjustment values. It does not contain the source photo. Versioning allows future migrations when new controls are added or existing ranges change.

### Preview renderer

The vertical slice uses CSS filter crossfades. The production renderer will evaluate the same settings through a WebGL pipeline. Crossfading between rendered frames avoids visible jumps without animating expensive filter or layout properties.

### Export renderer

The vertical slice uses Canvas 2D to prove full-resolution JPEG export. The production path will render in tiles, enforce memory limits, apply orientation once, and verify output dimensions. Preview quality and export quality must use the same parameter semantics.

### Native image adapter

A platform interface will expose open, decode, metadata, save, and cancel operations. Browser and Tauri implementations can differ while the interface remains shared. Native code must return structured errors for unsupported camera models and compression modes.

### RAW decoder

LibRaw is the leading candidate because its supported-camera list covers Canon, Fuji, Sony, Nikon, and many other manufacturers when built with the required features. Integration is not yet implemented. Decoder version and compile options are part of every support test because an extension alone does not establish support.

References:

- [Tauri architecture](https://v2.tauri.app/concept/architecture/)
- [Tauri Vite setup](https://v2.tauri.app/start/frontend/vite/)
- [LibRaw supported cameras](https://www.libraw.org/supported-cameras)

## Local data

Photos remain local. Personal presets and settings will use application-local storage. Test RAW/JPEG pairs stay in the ignored `fixtures/` directory by default. Nothing personal should be committed to this public repository without explicit permission.

## Security and privacy

- Use native scoped file access rather than broad filesystem permission.
- Treat metadata and decoder input as untrusted.
- Do not overwrite source files.
- Do not silently upload photos or presets.
- Keep dependency and native decoder updates visible in support documentation.
- Add content security policy restrictions before public distribution.

## Native build prerequisite

The current Mac has Node.js and npm but no Rust toolchain on `PATH`. The generated Tauri crate currently declares Rust 1.92. Install the toolchain and platform prerequisites before attempting `npm run tauri dev`. Windows also needs the Microsoft C++ build tools and WebView2 setup described by Tauri.
