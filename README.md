# QuickPreset

QuickPreset is a local-first photo editor built around a short workflow: open a photo, choose a preset, fine-tune it, and export a copy. The original file is never overwritten.

The primary target is a smooth desktop app for macOS and Windows. The same React interface will be adapted for the web after the desktop foundation is established. Photos are processed locally, with no account or cloud upload required.

## Current status

The interface vertical slice is complete and the project is entering the desktop foundation phase. This is not a finished RAW editor.

A double-clickable macOS preview app is available for the current standard-image editor. It packages the production build, starts a loopback-only local server, and opens the default browser. It does not require Terminal or Node.js to run. This unsigned convenience app is not the final Tauri desktop build and does not add RAW support.

To rebuild the Mac preview on a development machine:

```bash
npm run package:preview
```

The output is written to `release/QuickPreset Preview.app` and `release/QuickPreset-macOS-Preview.zip`. Open the app directly, or unzip the archive first. Keep the preview app open while using it and quit it from the Dock to stop its local server. It uses the macOS Python 3 runtime at `/usr/bin/python3`.

Working in the browser and Mac preview:

- Open JPEG, PNG, and WebP files
- Apply eight built-in looks
- Adjust preset amount, exposure, contrast, and saturation
- Hold to compare with the original
- Export a full-resolution JPEG
- Use keyboard shortcuts and reduced-motion-aware transitions

Not implemented yet:

- Canon, Fuji, Sony, or other camera RAW decoding
- Native file dialogs and desktop installers
- Custom preset persistence and import/export
- Crop, rotate, and full color-managed rendering
- Non-destructive project history

## Development

Requirements:

- Node.js 22 or a compatible current LTS release
- npm
- Rust and the platform prerequisites from the [Tauri guide](https://v2.tauri.app/start/prerequisites/) for native desktop builds

```bash
npm install
npm run dev
```

The Vite development server listens on port 3000. Additional CLI host and port arguments are forwarded to Vite.

```bash
npm run build
npm run lint
```

Browser integration tests cover the editing workflow, export, keyboard shortcuts, reduced motion, console errors, and missing responses:

```bash
npx playwright install chromium
npm run test:e2e
```

To start the native shell after installing Rust and the Tauri prerequisites:

```bash
npm run tauri dev
```

## Project structure

```text
src/
  components/       Interface controls and dialogs
  lib/              Preset math and browser image I/O
  types/            Shared editor types
  App.tsx           Editor workspace and interaction state
  App.css           Workspace layout and component styling
  index.css         Design tokens, accessibility, and global defaults
src-tauri/           Native desktop shell
docs/                Product, architecture, motion, and RAW support plans
```

The current browser image pipeline uses CSS filters for preview and Canvas 2D for JPEG export. It proves the interaction flow only. The production engine will use a shared parameter model with GPU preview rendering, tiled full-resolution export, and native RAW decoding.

## Documentation

- [Product plan](docs/PRODUCT_PLAN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Motion and interaction standard](docs/MOTION.md)
- [RAW format concerns and sample checklist](docs/RAW_SUPPORT.md)

## Repository visibility and license

The source is publicly readable so others can follow the project. QuickPreset is currently a personal-use project, and no public app release is promised yet. No open-source license has been selected, so default copyright rules apply until one is added.

## Main dependencies

React, TypeScript, Vite, Tauri, Motion, Radix UI, Lucide icons, and Manrope. The initial component foundation was generated from the Kimi webapp scaffold and reduced to the components used by this project.
