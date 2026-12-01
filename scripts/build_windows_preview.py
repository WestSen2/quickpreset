#!/usr/bin/env python3
"""Build and package the double-click Windows x64 QuickPreset prototype."""

from pathlib import Path
import os
import shutil
import subprocess
import zipfile

from build_windows_raw_decoder import ROOT, BUILD, DEPS, WINDOWS, build_decoder, check_members, download

RELEASE = ROOT / "release"
FOLDER_NAME = "QuickPreset-Windows-x64"
PACKAGE = RELEASE / FOLDER_NAME
ZIP = RELEASE / "QuickPreset-Windows-x64-Prototype.zip"
WEBVIEW_VERSION = "0.12.0"
WEBVIEW_URL = f"https://github.com/webview/webview/archive/refs/tags/{WEBVIEW_VERSION}.tar.gz"
WEBVIEW_SHA256 = "e2c8d0bed3fcd13e624074448b7d3b1d0b0d03546a15839f17ee0013f2cba1db"
WEBVIEW2_VERSION = "1.0.4370.26"
WEBVIEW2_URL = f"https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/{WEBVIEW2_VERSION}"
WEBVIEW2_SHA256 = "1c0dacac84b70109b3fd42f90c53a0ba942abc3a87590d7a4e0ccd86e4a06cf4"


def prepare_webview():
    archive = DEPS / f"webview-{WEBVIEW_VERSION}.tar.gz"
    download(WEBVIEW_URL, archive, WEBVIEW_SHA256)
    source = DEPS / f"webview-{WEBVIEW_VERSION}"
    if not source.is_dir():
        import tarfile
        with tarfile.open(archive, "r:gz") as package:
            check_members(package.getnames())
            package.extractall(DEPS)
    header = (source / "core/include/webview/webview.h").read_text()
    header = header.replace("CSIDL_APPDATA", "CSIDL_LOCAL_APPDATA")
    header = header.replace("PathCombineW(userDataFolder, dataPath, currentExeName);",
                            'PathCombineW(userDataFolder, dataPath, L"QuickPreset");')
    output = WINDOWS / "webview.h"
    output.write_text(header)
    return source, output


def prepare_webview2():
    archive = DEPS / "webview2.nupkg"
    download(WEBVIEW2_URL, archive, WEBVIEW2_SHA256)
    destination = DEPS / "webview2"
    header = destination / "build/native/include/WebView2.h"
    loader = destination / "build/native/x64/WebView2Loader.dll"
    license_file = destination / "LICENSE.txt"
    if not header.is_file() or not loader.is_file() or not license_file.is_file():
        destination.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(archive) as package:
            for member in ("build/native/include/WebView2.h", "build/native/x64/WebView2Loader.dll", "LICENSE.txt"):
                package.extract(member, destination)
    return header, loader, license_file


def verify_pe(tools, executable):
    suffix = ".exe" if os.name == "nt" else ""
    objdump = tools / "bin" / f"llvm-objdump{suffix}"
    if not objdump.is_file():
        objdump = tools / "bin" / f"x86_64-w64-mingw32-objdump{suffix}"
    result = subprocess.run([str(objdump), "-f", "-p", str(executable)], check=True,
                            capture_output=True, text=True).stdout
    if "coff-x86-64" not in result and "architecture: x86_64" not in result:
        raise RuntimeError(f"{executable.name} is not a Windows x86-64 executable.")
    imports = [line.strip() for line in result.splitlines() if "DLL Name:" in line]
    report = WINDOWS / f"{executable.stem}-pe.txt"
    report.write_text(result)
    forbidden = [line for line in imports if any(name in line.lower() for name in
                 ("libraw", "zlib", "libc++", "libgcc", "libstdc++", "webview2loader"))]
    if forbidden:
        raise RuntimeError(f"Unexpected portable runtime imports: {forbidden}")
    print(f"Verified {executable.name}: PE32+ x86-64, {len(imports)} system/runtime DLL imports.")


def main():
    tools, libraw_source, zlib_source, zlib_library, libraw_library = build_decoder()
    webview_source, webview_header = prepare_webview()
    webview2_header, webview2_loader, webview2_license = prepare_webview2()
    subprocess.run([shutil.which("npm") or "npm", "run", "build"], cwd=ROOT, check=True)
    suffix = ".exe" if os.name == "nt" else ""
    compiler = tools / "bin" / f"x86_64-w64-mingw32-clang++{suffix}"
    executable = WINDOWS / "bin" / "QuickPreset.exe"
    subprocess.run([
        str(compiler), "-std=c++17", "-O2", "-DNDEBUG", "-DLIBRAW_NODLL",
        "-DWEBVIEW_MSWEBVIEW2_BUILTIN_IMPL=0", "-DWEBVIEW_MSWEBVIEW2_EXPLICIT_LINK=1",
        "-Wno-deprecated-declarations", f"-I{WINDOWS}", f"-I{webview2_header.parent}",
        f"-I{libraw_source}", f"-I{zlib_source}", f"-I{ROOT / 'native/raw'}",
        str(ROOT / "native/windows/QuickPresetApp.cpp"),
        str(ROOT / "native/windows/loopback_server.cpp"),
        str(ROOT / "native/raw/raw_decoder.cpp"), str(ROOT / "native/raw/png_encoder.cpp"),
        str(libraw_library), str(zlib_library), "-static", "-mwindows", "-lws2_32",
        "-ladvapi32", "-lole32", "-lshell32", "-lshlwapi", "-luser32", "-lversion",
        "-lcomdlg32", "-o", str(executable),
    ], cwd=ROOT, check=True)
    decoder = WINDOWS / "bin" / "quickpreset-raw-decoder.exe"
    verify_pe(tools, executable)
    verify_pe(tools, decoder)

    shutil.rmtree(PACKAGE, ignore_errors=True)
    PACKAGE.mkdir(parents=True)
    RELEASE.mkdir(exist_ok=True)
    shutil.copy2(executable, PACKAGE / "QuickPreset.exe")
    shutil.copy2(decoder, PACKAGE / "quickpreset-raw-decoder.exe")
    shutil.copy2(webview2_loader, PACKAGE / "WebView2Loader.dll")
    shutil.copytree(ROOT / "dist", PACKAGE / "web")
    (PACKAGE / "OPEN-QUICKPRESET.txt").write_text(
        "QuickPreset Windows x64 Prototype\n\n"
        "1. Keep all files together in this folder.\n"
        "2. Double-click QuickPreset.exe.\n\n"
        "No Python, Node.js, .NET, terminal command, or separate LibRaw installation is needed.\n"
        "Microsoft WebView2 Runtime is required and is already included with most Windows 11 systems.\n"
        "If prompted, install the Evergreen WebView2 Runtime from Microsoft and reopen the app.\n\n"
        "Open JPEG, PNG, WebP, Canon CR2, or Canon CR3 photos. Originals are never overwritten.\n"
        "This is an unsigned personal-use prototype. Windows SmartScreen may request confirmation.\n",
        encoding="utf-8")
    notices = PACKAGE / "licenses"
    for target, files in {
        "libraw": [(libraw_source / name, name) for name in ("LICENSE.LGPL", "LICENSE.CDDL", "COPYRIGHT")],
        "zlib": [(zlib_source / "README", "README")],
        "webview": [(webview_source / "LICENSE", "LICENSE")],
        "webview2": [(webview2_license, "LICENSE.txt")],
    }.items():
        directory = notices / target
        directory.mkdir(parents=True)
        for source, name in files:
            shutil.copy2(source, directory / name)
    shutil.copy2(ROOT / "THIRD_PARTY_NOTICES.md", PACKAGE / "THIRD_PARTY_NOTICES.md")
    ZIP.unlink(missing_ok=True)
    shutil.make_archive(str(ZIP.with_suffix("")), "zip", root_dir=RELEASE, base_dir=FOLDER_NAME)
    print(f"Windows app: {PACKAGE / 'QuickPreset.exe'}")
    print(f"Windows ZIP: {ZIP}")


if __name__ == "__main__":
    main()
