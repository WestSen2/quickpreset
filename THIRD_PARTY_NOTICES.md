# Third-party notices

## LibRaw 0.22.3

The QuickPreset Mac and Windows prototypes bundle native decoders built with LibRaw 0.22.3.

- Upstream project: https://www.libraw.org/
- Source: https://github.com/LibRaw/LibRaw/tree/0.22.3
- Source archive: https://github.com/LibRaw/LibRaw/archive/refs/tags/0.22.3.tar.gz
- Archive SHA-256: `7edf96c5b70cff88980a02ab0fc8af125cb6a4a377985573c654439d9d02355c`
- Copyright: Copyright (C) 2008-2025 LibRaw LLC

LibRaw is free software distributed under a dual license. The user may choose the GNU Lesser General Public License version 2.1 or the Common Development and Distribution License version 1.0. Complete license texts and the upstream copyright notice are bundled at:

```text
Mac:     QuickPreset.app/Contents/Resources/licenses/libraw/
Windows: QuickPreset-Windows-x64/licenses/libraw/
```

The upstream notice also attributes dcraw.c to Dave Coffin, DCB demosaic and FBDD denoise to Jacek Gozdz, the X3F library to Roland Karlsson, and portions of the Adobe DNG SDK 1.4 to Adobe Systems Incorporated. See the bundled `COPYRIGHT` file for the applicable notices and license descriptions.

QuickPreset's adapter and reproducible build scripts are available at `native/raw/` and `scripts/build_raw_decoder.py` / `scripts/build_windows_raw_decoder.py`. The scripts verify the pinned source archive and build LibRaw locally without a system-wide LibRaw installation.

## zlib 1.3.1

The Windows app statically links zlib 1.3.1 for LibRaw compression support and streaming PNG encoding.

- Upstream project: https://zlib.net/
- Source archive: https://zlib.net/fossils/zlib-1.3.1.tar.gz
- Archive SHA-256: `9a93b2b7dfdac77ceba5a558a580e74667dd6fede4585b91eefb60f03b72df23`
- Copyright: Copyright (C) 1995-2024 Jean-loup Gailly and Mark Adler

zlib is distributed under the permissive zlib license. The upstream `README`, including its license terms, is bundled at `licenses/zlib/README` in the Windows package.

## webview 0.12.0

The Windows native shell uses webview 0.12.0 to host Microsoft WebView2. QuickPreset applies a small build-time configuration patch so its user-data folder is `%LOCALAPPDATA%\QuickPreset` rather than the wrapper's default roaming executable-name folder.

- Upstream project: https://github.com/webview/webview
- Source archive: https://github.com/webview/webview/archive/refs/tags/0.12.0.tar.gz
- Archive SHA-256: `e2c8d0bed3fcd13e624074448b7d3b1d0b0d03546a15839f17ee0013f2cba1db`
- Copyright: Copyright (c) 2017 Serge Zaitsev; Copyright (c) 2022 Steffen André Langnes

The wrapper is distributed under the MIT License. Its complete license is bundled at `licenses/webview/LICENSE` in the Windows package.

## Microsoft WebView2 SDK 1.0.4370.26

The Windows build uses the official native WebView2 headers and ships the official x64 `WebView2Loader.dll`. WebView2 Runtime is a separate Microsoft system dependency and is not redistributed inside the ZIP.

- SDK package: https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4370.26
- Package archive: https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/1.0.4370.26
- Package SHA-256: `1c0dacac84b70109b3fd42f90c53a0ba942abc3a87590d7a4e0ccd86e4a06cf4`
- Runtime download: https://developer.microsoft.com/microsoft-edge/webview2/

The SDK license is bundled at `licenses/webview2/LICENSE.txt`. Microsoft Edge WebView2 Runtime is subject to Microsoft's own software license terms.

## llvm-mingw 20261117, build host only

The reproducible Windows build downloads a pinned llvm-mingw toolchain into ignored `build/deps/`. This compiler and its LLDB/developer tools are build dependencies only and are not shipped in the application ZIP.

- Upstream project: https://github.com/mstorsjo/llvm-mingw
- Release: https://github.com/mstorsjo/llvm-mingw/releases/tag/20261117
- macOS universal archive SHA-256: `98d340bbb8d46b09ad6886ffba88bd9d5415e131c316de48e6bd7647377446aa`
- Windows x64 archive SHA-256: `4d002e330a0f703625aa5ccbc37e96f8f824413e163bfc7336774aabd2c3a412`

The application is statically linked with the toolchain's target runtime components. The resulting PE imports are checked during packaging for unintended separate LibRaw, zlib, C++ runtime, or loader DLL dependencies.
