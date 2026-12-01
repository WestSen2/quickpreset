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

- The desktop app opens in its own native Mac or Windows window without Terminal.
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
- Canon CR2 and CR3 decode through LibRaw in the desktop apps and use the existing adjustment and export workflow. Browser RAW support remains explicitly unimplemented.
- Windows CI verifies real CR2/CR3 decoder and loopback API behavior. Physical Windows GUI acceptance still requires a manual run on the user's machine.

## Verification results

Verified locally on macOS:

- Production build and lint passed.
- All 10 Playwright browser integration tests passed with no browser console errors, page errors, or 404 responses.
- All six existing native RAW decoder and loopback API tests passed with the local Canon sample set after the shared decoder refactor.
- Native PNG tests passed for RGB pixels, dimensions, all chunk CRCs, compression, and inconsistent-dimension rejection.
- Pointer-drag regression coverage confirmed that slider and curve edits preserve the photo layer instead of flashing against the dark workspace.
- Histogram and tone-curve checks covered visible preview changes, preset reuse, and changed exported pixels.
- Standard JPEG export had the original 1200 × 800 dimensions and measurably changed pixels after applying a preset.
- CUBE import changed both preview and exported pixels.
- Multi-photo export produced correctly named JPEGs at 1200 × 800, 640 × 480, and 320 × 240 inside the ZIP.
- Canon EOS M50 CR3 decoded at 6024 × 4020. Earlier packaged-app testing applied exposure and tone-curve edits and exported a coherent full-resolution JPEG whose pixels differed measurably from the unedited decode.
- Canon EOS 6D CR2 opened in the packaged app at 3670 × 5496 with a correct portrait preview. Two Canon EOS 60D CR2 samples also decoded at their expected landscape and portrait dimensions.
- No matching in-camera JPEG references were available, so exact camera JPEG parity is not claimed.
- Native Mac open/save dialogs, CUBE import, personal-preset restart persistence, and orphaned-helper shutdown were verified in the earlier Mac milestone; the lifecycle test passed again after the Windows changes.

Windows build verification on the macOS host:

- `QuickPreset.exe` and `quickpreset-raw-decoder.exe` cross-compiled as PE32+ x86-64 executables.
- Imports contain no separate LibRaw, zlib, C++ runtime, or WebView2Loader dependency. The official loader ships beside the app and is loaded at runtime.
- `release/QuickPreset-Windows-x64-Prototype.zip` passed archive integrity checks and contains all web assets and notices.
- No physical Windows GUI test has occurred on the user's machine. Cross-compilation is not represented as UI verification.

Windows runtime verification on `windows-latest`:

- GitHub Actions run [46700030218](https://github.com/WestSen2/quickpreset/actions/runs/46700030218) passed at commit `78e2c8cf605537897d6804960f1ee6d6aae06d72` on Windows Server 2025.
- The native build and frontend production build completed, both PE32+ x86-64 import checks passed, and the Windows ZIP artifact uploaded successfully.
- Checksum-verified Canon EOS 6D CR2 and EOS M50 CR3 samples passed direct CLI decoding at 3670 × 5496 and 6024 × 4020, with exact binary PPM payload lengths.
- The loopback API returned full-resolution PNGs for both samples: 53,492,745 bytes for CR2 and 67,524,216 bytes for CR3, with matching metadata dimensions.
- RAW availability, bundled HTML, corrupt-input rejection, Origin rejection, traversal protection, and request-size limits passed.
- This verifies native Windows execution and API behavior, not the interactive WebView2 GUI, native dialogs, restart persistence, or SmartScreen.

## Explicitly deferred

Evoto accounts, online community, server-issued preset tokens, proprietary AI retouching, tethering, and exact reproduction of commercial preset looks. These are outside the local prototype and are not implied by the interface.
