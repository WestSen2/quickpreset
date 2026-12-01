# RAW implementation, format concerns, and sample checklist

## Current implementation

The Mac desktop app decodes CR2 and CR3 through a bundled LibRaw 0.22.3 executable. The Windows x64 desktop app links the same decoder into its native C++ process and returns PNG through its loopback API. Both paths use the actual full-resolution RAW data, camera white balance, 8-bit RGB, and sRGB. They do not use half-size decoding or substitute an embedded JPEG preview. The decoded pixels feed the existing presets, adjustments, histogram, tone curve, and full-resolution JPEG export.

Browser RAW decoding is not implemented. Original RAW files are never modified. Windows CLI and loopback API verification passed in GitHub Actions run [46700030218](https://github.com/WestSen2/quickpreset/actions/runs/46700030218) on `windows-latest`, using real EOS 6D CR2 and EOS M50 CR3 samples. Physical Windows WebView2 GUI verification is a separate manual requirement.

Build and test the Mac decoder with:

```bash
/usr/bin/python3 scripts/build_raw_decoder.py
/usr/bin/python3 scripts/test_raw_decoder.py
```

Build and test the Windows decoder and package with:

```bash
python3 scripts/build_windows_preview.py
python3 scripts/test_windows_runtime.py
```

The Windows runtime script requires a real Windows host. GitHub Actions runs it on `windows-latest` with public Canon samples; it does not exercise the interactive WebView2 GUI. Both build scripts download pinned sources, verify SHA-256 checksums, and keep dependencies under ignored `build/`. See [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) for licensing and bundled notice locations.

### Verified Canon samples

| Camera | Format | Decoded dimensions | LibRaw orientation value | Verification |
| --- | --- | ---: | ---: | --- |
| Canon EOS M50 | CR3 | 6024 × 4020 | 0 | Direct decode, loopback API, packaged-app preview, exposure and tone-curve edit, full-resolution JPEG export |
| Canon EOS 6D | CR2 | 3670 × 5496 | 5 | Direct decode and packaged-app portrait preview |
| Canon EOS 60D | CR2 | 5202 × 3464 | 0 | Direct decode and visual inspection |
| Canon EOS 60D | CR2 | 3464 × 5202 | 5 | Direct decode and visual inspection |

The native M50 export was 6024 × 4020. Its pixels differed measurably from the unedited decode, and the resized export was visually coherent. The 6D CR2 opened in the packaged app at the expected portrait dimensions with a visible preview. All four direct decodes were visually inspected.

There are no matching straight-out-of-camera JPEG references in the current test kit. These checks establish decoding, orientation, editing, and export, not exact Canon JPEG color or tone parity.

### Current limits

- The decoder accepts at most 150 MB and rejects output over 120 MP.
- The first version is memory-intensive because source RAW, PPM, PNG, browser image, and canvas buffers can coexist.
- The current decode settings are not a camera manufacturer's complete rendering pipeline.
- Other Canon models, CRAW, Dual Pixel RAW, new firmware, and compression variants need separate tests.
- Fuji RAF and Sony ARW are not supported claims until real samples pass the pipeline.

## The extension is not the support contract

A `.CR3`, `.RAF`, or `.ARW` extension does not guarantee that every file can be decoded. Support depends on camera model, sensor layout, firmware, compression mode, decoder version, and decoder build options. QuickPreset will track support by that combination rather than claiming blanket brand support.

There are also three different support levels:

1. Extract an embedded preview for quick viewing.
2. Decode and export the actual RAW data with consistent color and orientation.
3. Match the camera manufacturer's JPEG or proprietary picture style.

Level 3 is not an initial promise. Paired JPEGs are references for comparison, not files that QuickPreset should silently export in place of the RAW edit.

## Canon: CR2, CR3, and CRAW

CR2 is older and generally has broader decoder coverage. CR3 uses a newer container and has multiple compression variants, including lossy CRAW on supported cameras. New camera models can require decoder updates even when an older CR3 file works. Dual Pixel RAW and other special modes need separate evaluation and are not assumed to work.

Needed for broader Canon verification:

- Exact camera model for each file
- Original CR2 and CR3 samples across the compression modes actually used
- The matching out-of-camera JPEG from the same frame
- Compression setting: standard RAW, CRAW, or another mode
- Note if Dual Pixel RAW or a special camera mode was enabled

## Fujifilm: RAF

Fujifilm cameras use different sensor layouts. Many X-series bodies use X-Trans rather than Bayer, which requires a different demosaicing path and can change fine-detail results. Compressed, lossless-compressed, and uncompressed RAF files need separate checks. GFX files add a significant memory burden. Camera film simulations are proprietary looks and should not be advertised as exact preset matches.

Needed if Fuji support is desired:

- Camera model and sensor generation
- RAW compression setting
- Original RAF plus matching JPEG
- Film simulation selected in camera
- One normal photo and one with fine detail or foliage

There is no need to source every Fuji sensor type now. Start with cameras the owner actually uses.

## Sony: ARW

Sony ARW support varies by camera generation and compression choice. Uncompressed, lossless-compressed, and lossy-compressed files should be tested separately when available. Pixel-shift multi-image formats and other computational modes are outside the first version.

Needed if Sony support is desired:

- Camera model
- RAW compression setting
- Original ARW plus matching JPEG
- Note whether the file came from pixel-shift or another multi-frame mode

## Other formats worth planning for

- Nikon NEF: compression matters, especially high-efficiency HE/HE* modes. LibRaw's February 2025 list explicitly notes that HE/HE* are not supported for some listed Nikon models, so these files require individual verification rather than assumptions.
- Panasonic RW2 and OM System/Olympus ORF: generally decoder-dependent by model; high-resolution multi-shot modes are separate cases.
- Pentax PEF and Leica DNG/RWL: camera and compression still matter even when DNG is involved.
- Sigma X3F: Foveon sensor data differs substantially from Bayer/X-Trans and should be a separate support decision.
- Phone and drone DNG: often easier to decode, but color profiles, semantic masks, and computational photography data may not be reproduced.
- Apple ProRAW: stored as DNG but includes additional processing information; basic DNG decoding is not full ProRAW support.
- HEIC/HEIF: still-image container support is separate from RAW decoding and may depend on platform codecs.
- TIFF: can be an ordinary rendered image or a container for specialized data. It needs file inspection rather than extension-based routing.

## Sample kit for each camera actually used

Provide three to five representative frames per camera model when possible:

1. A normal daylight photo
2. A backlit or high-contrast scene
3. A low-light or high-ISO photo
4. A portrait or rotated photo to verify orientation
5. A fine-detail scene for Fuji/X-Trans or demosaicing checks

For every frame:

- Keep the original RAW and straight-out-of-camera JPEG together.
- Do not rename, edit, re-export, or let a cloud service transcode them.
- Record camera model, firmware if known, compression setting, lens, orientation, and in-camera picture style/film simulation.
- Use non-sensitive photos. Location metadata can remain for local testing but should be removed before any public fixture is approved.

## Privacy and repository rule

The GitHub repository is public. Camera samples belong in the local, ignored `fixtures/` directory by default. Do not commit personal photos, faces, private locations, or metadata without explicit approval. A future public regression corpus should use only photos cleared for redistribution.

## Decoder validation

For each supported combination, record:

- Camera and firmware
- File extension and compression
- Decoder version and build options
- Embedded preview success, if that optional path is added
- Full RAW decode success
- Dimensions and orientation
- Export success and memory use
- Visual differences from the paired JPEG

LibRaw maintains model-specific support lists and notes that support also depends on compilation features. Its documentation is the starting reference, not a substitute for testing our actual integration: https://www.libraw.org/supported-cameras
