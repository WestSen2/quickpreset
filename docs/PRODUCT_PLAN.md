# Product plan

## Product promise

QuickPreset should make a photo look better in a few seconds without making the user learn a professional editing suite. The desktop app comes first, followed by a website that reuses the interface and editing model.

The original image is always preserved. Every edit is represented by parameters that can be reset, saved as a preset, and rendered again at export size.

## Experience principles

1. The photo occupies most of the window.
2. Presets are visible before detailed controls.
3. Every action gives immediate visual feedback.
4. Motion is short, interruptible, and optional through reduced-motion preferences.
5. The user never needs an account, upload, or cloud service.
6. Unsupported files fail clearly and never silently substitute a lower-quality export.

## Interface

The desktop workspace has three regions:

- Left: eight built-in presets, followed by personal presets in a later milestone
- Center: photo preview, drag-and-drop target, comparison control, file details, and loading states
- Right: preset amount and grouped light/color controls
- Header: open, reset, and export actions

Planned comparison modes include hold-to-view and a draggable split view. Keyboard shortcuts will supplement visible controls rather than replace them.

## Initial preset collection

- Natural
- Bright & Airy
- Warm
- Cool
- Moody
- High Contrast
- Soft Matte
- Black & White

These names describe starting points, not exact reproductions of camera film simulations or third-party commercial presets.

## Milestones

### 1. Interface vertical slice

- Shared React/TypeScript project and Tauri shell
- Eight preset definitions
- JPEG, PNG, and WebP browser input
- Basic adjustments, comparison, and JPEG export
- Motion system, keyboard operation, and reduced-motion behavior

### 2. Desktop foundation

- Native open/save dialogs and file associations
- Persistent application settings
- Edit history and custom preset storage
- Versioned preset JSON import/export
- macOS and Windows development builds

### 3. Editing engine

- WebGL preview pipeline
- Tiled full-resolution rendering
- Crop, rotate, flip, and straighten
- Highlights, shadows, whites, blacks, temperature, tint, and vibrance
- Metadata orientation and explicit keep/strip export options

### 4. Camera RAW

- Decoder integration behind a platform-independent interface
- Embedded-preview loading for speed where reliable
- Full RAW rendering for export
- Camera/model/compression support matrix generated from real tests
- Paired RAW/JPEG regression fixtures with explicit usage permission

### 5. Website adaptation

- Standard image support first
- Installable PWA evaluation
- Clearly marked format and memory limitations
- No assumption that browser RAW support matches desktop support

### 6. Release preparation

- Real Windows and macOS testing
- Installer packaging and update strategy
- Icons, onboarding, error recovery, and accessibility audit
- Code signing only when public distribution is approved

## Deliberately deferred

AI edits, healing, layers, local masks, batch editing, cloud sync, lens profiles, advanced noise reduction, HDR, and digital asset management. These can be reconsidered after the single-photo preset workflow is fast and reliable.

## Verification baseline

The busiest standard view should remain responsive at 60 fps on a typical development machine. Interface transitions should stay below 300 ms, sliders must update without waiting for animation, and large-image decode/export work must not block controls. Tests will include keyboard navigation, reduced motion, failed decodes, cancelled dialogs, repeated file opens, original-file preservation, and export dimensions.
