# Product plan

## Product promise

QuickPreset should make a photo look better in a few seconds without making the user learn a professional editing suite. The desktop apps come first, followed by a website that reuses the interface and editing model.

The original image is always preserved. Every edit is represented by parameters that can be reset, saved as a preset, and rendered again at export size.

The current milestone includes functional Mac and Windows x64 desktop prototypes with Canon CR2/CR3 support. Their preset-management and batch-editing scope is mapped against the reviewed Evoto preset editor reference in [EVOTO_PARITY.md](EVOTO_PARITY.md). Mac uses Swift/WebKit for rapid validation; Windows uses native C++/WebView2. Tauri remains the cross-platform production path.

## Experience principles

1. The photo occupies most of the window.
2. Presets are visible before detailed controls.
3. Every action gives immediate visual feedback.
4. Motion is short, interruptible, and optional through reduced-motion preferences.
5. The user never needs an account, upload, or cloud service.
6. Unsupported files fail clearly and never silently substitute a lower-quality export.

## Prototype interface

- Left: searchable presets, category filters, favorites, and personal-preset management
- Center: photo preview, drag-and-drop target, comparison control, file details, loading states, and multi-photo filmstrip
- Right: live RGB histogram, preset amount, grouped light/color controls, and a five-point RGB tone curve
- Header: open, sync, reset, and export actions
- Dialogs: preset creation and management, JSON/XMP/CUBE import, offline sharing, and single/batch export

The prototype includes hold-to-view comparison and keyboard shortcuts. Tone-curve points support dragging, arrow keys, Shift for larger steps, Home/End, and reset. A draggable split comparison remains a possible later addition.

## Built-in preset collection

The 16 built-in looks are organized as follows:

- Natural: Natural, Bright & Airy, Warm, Cool
- Portrait: Portrait Soft, Portrait Color
- Wedding: Wedding Glow, Wedding Film
- Family: Family Warm
- Baby & Child: Baby Soft, Child Color
- Maternity: Maternity Glow
- Creative: Moody, High Contrast, Soft Matte, Black & White

These names describe starting points, not exact reproductions of camera film simulations or third-party commercial presets. Users can also save their current adjustments and tone curve as personal presets, categorize and favorite them, exchange JSON files, and share offline `QP1.` codes.

## Milestones

### 1. Mac desktop prototype: completed

- Native Swift/WebKit window with open/save dialogs
- Sixteen built-in presets with search and categories
- JPEG, PNG, and WebP input
- Canon CR2/CR3 full-resolution decoding through bundled LibRaw 0.22.3
- Basic adjustments, comparison, and full-resolution JPEG export for standard images and decoded Canon RAW
- Stable slider rendering without photo-layer remounts or dark crossfade flashes
- Live RGB histogram and five-point RGB tone curve with preview and export support
- Personal preset creation, management, persistence, import/export, and offline sharing
- Basic XMP mapping and functional 3D CUBE LUT import
- Multi-photo filmstrip, independent settings, sync to all, and batch ZIP export
- Motion system, keyboard operation, and reduced-motion behavior
- Browser, decoder, and native image-workflow verification

### 2. Windows x64 prototype: implemented, runtime verification gated by CI and user machine

- Native WebView2 window with persistent `%LOCALAPPDATA%\QuickPreset` data
- Double-click unsigned ZIP package with no Python, Node.js, .NET, or LibRaw installation requirement
- Static Windows LibRaw and zlib builds from pinned, checksum-verified sources
- Shared full-resolution CR2/CR3 decoding with binary-safe standalone decoder diagnostics
- Loopback-only asset server and PNG API with origin, traversal, size, pixel, and timeout safeguards
- Native save dialog, atomic export writes, and persistent personal presets
- PE architecture/import inspection and package integrity checks on the build host
- Real Windows CR2/CR3 CLI and API tests through GitHub Actions
- Manual WebView2 UI, save-dialog, preset-restart, and SmartScreen validation on the user's Windows machine

### 3. Cross-platform production foundation

- Move the validated interface and native bridge to Tauri
- Installer, file associations, and application settings
- Edit history and non-destructive project storage
- Structured crash/error reporting and recovery
- Signed distribution only if public release is approved

### 4. Editing engine

- WebGL or native GPU preview pipeline
- Tiled full-resolution rendering and bounded memory use
- Crop, rotate, flip, and straighten
- Highlights, shadows, whites, blacks, temperature, tint, and vibrance
- Metadata orientation and explicit keep/strip export options
- Broader, versioned XMP compatibility

### 5. Camera RAW expansion

- Reduce memory use with tiled or streaming decode and export
- Add optional embedded-preview loading for speed without replacing full RAW export
- Generate a camera/model/compression support matrix from real tests
- Collect paired RAW/JPEG regression fixtures with explicit usage permission
- Test CRAW, Dual Pixel RAW, and additional Canon models independently
- Add Fuji RAF, Sony ARW, and other requested formats only after sample verification
- Evaluate browser RAW decoding separately; desktop support does not imply browser support

### 6. Website adaptation

- Standard image support first
- Installable PWA evaluation
- Clearly marked format and memory limitations
- No assumption that browser RAW support matches desktop support

### 7. Release preparation

- Repeated real Windows and macOS testing
- Installer packaging and update strategy
- Icons, onboarding, error recovery, and accessibility audit
- Performance validation on representative large photo sets and high-resolution RAW files
- Code signing and distribution only when public release is approved

## Deliberately deferred

AI retouching, healing, layers, local masks, cloud sync, lens profiles, advanced noise reduction, HDR, tethering, and digital asset management. Batch editing is implemented at prototype scale, but background queues, selective sync, naming rules, and very large batches remain production work.

## Verification baseline

The busiest standard view should remain responsive at 60 fps on a typical development machine. Interface transitions should stay below 300 ms, sliders must update without waiting for animation, and large-image decode/export work must not block controls. Tests include keyboard navigation, reduced motion, failed decodes, original-file preservation, export dimensions, changed output pixels, preset persistence, CUBE processing, real Canon CR2/CR3 decoding, native CR3 edit/export, and helper shutdown. Windows adds real CLI/API tests, binary stream validation, and local request security checks. GUI responsiveness, cancelled dialogs, repeated opens, and preset restart persistence still require measurement on the user's Windows machine and with larger RAW batches.
