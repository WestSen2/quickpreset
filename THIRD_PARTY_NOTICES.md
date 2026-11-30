# Third-party notices

## LibRaw 0.22.3

The QuickPreset Mac prototype bundles a native decoder built with LibRaw 0.22.3.

- Upstream project: https://www.libraw.org/
- Source: https://github.com/LibRaw/LibRaw/tree/0.22.3
- Source archive: https://github.com/LibRaw/LibRaw/archive/refs/tags/0.22.3.tar.gz
- Archive SHA-256: `7edf96c5b70cff88980a02ab0fc8af125cb6a4a377985573c654439d9d02355c`
- Copyright: Copyright (C) 2008-2025 LibRaw LLC

LibRaw is free software distributed under a dual license. The user may choose the GNU Lesser General Public License version 2.1 or the Common Development and Distribution License version 1.0. The complete license texts and upstream copyright notice are bundled in the Mac app at:

```text
QuickPreset.app/Contents/Resources/licenses/libraw/LICENSE.LGPL
QuickPreset.app/Contents/Resources/licenses/libraw/LICENSE.CDDL
QuickPreset.app/Contents/Resources/licenses/libraw/COPYRIGHT
```

The upstream notice also attributes dcraw.c to Dave Coffin, DCB demosaic and FBDD denoise to Jacek Gozdz, the X3F library to Roland Karlsson, and portions of the Adobe DNG SDK 1.4 to Adobe Systems Incorporated. See the bundled `COPYRIGHT` file for the applicable notices and license descriptions.

QuickPreset's decoder adapter and reproducible local build script are available at `native/raw/quickpreset_raw_decoder.cpp` and `scripts/build_raw_decoder.py`. The build script downloads the pinned source archive, verifies its checksum, builds LibRaw locally, and links the decoder without requiring Homebrew or a system-wide LibRaw installation.
