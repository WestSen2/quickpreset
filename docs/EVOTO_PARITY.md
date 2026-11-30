# Preset editor reference and prototype scope

Reference reviewed on November 30, 2026: https://www.evoto.ai/features/preset-photo-editor

The reference page describes preset editing through four capabilities. QuickPreset reproduces the local workflows without copying Evoto branding, proprietary looks, accounts, or cloud services.

## Feature mapping

| Reference capability | Desktop prototype | Later production work |
| --- | --- | --- |
| Import and manage XMP to CUBE presets | Personal preset library, create/rename/delete, categories, favorites, QuickPreset JSON import/export, basic Adobe XMP mapping, and functional 3D CUBE LUT import | Broader XMP coverage, conflict handling, preset collections, cloud sync |
| Free themed preset filters | Sixteen built-in looks organized around Natural, Portrait, Wedding, Family, Baby & Child, Maternity, and Creative | Individually tuned looks tested on larger representative photo sets |
| Create and share custom presets | Save current adjustments, export a preset file, and copy/paste an offline `QP1.` share code | Optional account-backed unique tokens and community sharing |
| Synchronized batch editing | Open multiple photos, edit per photo, sync current settings to all, and export the set as a ZIP | Background queues, selective sync, batch naming rules, and large-set memory management |

## Prototype acceptance criteria

- The desktop app opens in its own native Mac window without Terminal.
- Multiple standard images can be opened and selected from a filmstrip.
- Every photo retains its own adjustment state.
- Sync applies the active photo's settings to every loaded photo.
- Batch export produces one ZIP containing full-resolution edited JPEGs.
- Users can create, rename, favorite, delete, import, and export personal presets.
- Personal presets survive application restart.
- XMP import maps supported core controls and clearly reports unsupported content.
- CUBE import produces a visible color transformation rather than only storing the file.
- Offline share codes can be copied and imported on another installation.
- Browser and native image tests verify standard-image editing and exports.
- The live histogram and five-point RGB tone curve respond to edits and affect full-resolution export. This is not full Adobe per-channel or parametric curve parity.
- CR2 and CR3 remain documented as decoder work, not falsely presented as working RAW support.

## Verification results

Verified on the Mac prototype:

- Production build and lint passed.
- All 10 Playwright browser integration tests passed.
- Tests found no browser console errors, page errors, or 404 responses.
- Pointer-drag regression coverage confirmed that slider and curve edits preserve the photo layer instead of flashing against the dark workspace.
- Histogram and tone-curve checks covered visible preview changes, preset reuse, and changed exported pixels.
- Standard JPEG export had the original 1200 × 800 dimensions and measurably changed pixels after applying a preset.
- CUBE import changed both preview and exported pixels.
- Multi-photo export produced correctly named JPEGs at 1200 × 800, 640 × 480, and 320 × 240 inside the ZIP.
- A real Canon EOS M50 CR3 sample was rejected clearly as unsupported. CR2 rejection was tested with a synthetic unsupported-file input; neither result implies RAW decoding.
- Native open/save dialogs opened JPEG and WebP samples and exported edited JPEGs, including a 320 × 240 curve-adjusted WebP export.
- A CUBE file was selected and imported through the native Open panel.
- A uniquely named personal preset survived a full application restart and was deleted through the UI afterward.
- The orphaned-helper lifecycle test passed, including loopback port shutdown.

## Explicitly deferred

Evoto accounts, online community, server-issued preset tokens, proprietary AI retouching, tethering, and exact reproduction of commercial preset looks. These are outside the local prototype and are not implied by the interface.
