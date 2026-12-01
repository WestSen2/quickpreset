#!/usr/bin/env python3
"""Build a portable Windows x64 LibRaw decoder with pinned local dependencies."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib
import os
import re
import shutil
import subprocess
import sys
import tarfile
import urllib.request
import zipfile

from build_raw_decoder import ARCHIVE as LIBRAW_ARCHIVE
from build_raw_decoder import SOURCE_DIR as MAC_LIBRAW_SOURCE
from build_raw_decoder import VERSION as LIBRAW_VERSION
from build_raw_decoder import download_source as download_libraw

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / "build"
DEPS = BUILD / "deps"
WINDOWS = BUILD / "windows"
ZLIB_VERSION = "1.3.1"
ZLIB_URL = f"https://zlib.net/fossils/zlib-{ZLIB_VERSION}.tar.gz"
ZLIB_SHA256 = "9a93b2b7dfdac77ceba5a558a580e74667dd6fede4585b91eefb60f03b72df23"
LLVM_VERSION = "20261117"
LLVM_MAC_ASSET = f"llvm-mingw-{LLVM_VERSION}-ucrt-macos-universal.tar.xz"
LLVM_MAC_SHA256 = "98d340bbb8d46b09ad6886ffba88bd9d5415e131c316de48e6bd7647377446aa"
LLVM_WINDOWS_ASSET = f"llvm-mingw-{LLVM_VERSION}-ucrt-x86_64.zip"
LLVM_WINDOWS_SHA256 = "4d002e330a0f703625aa5ccbc37e96f8f824413e163bfc7336774aabd2c3a412"
LLVM_URL = "https://github.com/mstorsjo/llvm-mingw/releases/download/" + LLVM_VERSION + "/"


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def download(url, destination, expected):
    destination.parent.mkdir(parents=True, exist_ok=True)
    if not destination.exists():
        temporary = destination.with_suffix(destination.suffix + ".part")
        try:
            with urllib.request.urlopen(url, timeout=120) as response, temporary.open("wb") as output:
                shutil.copyfileobj(response, output)
            temporary.replace(destination)
        finally:
            temporary.unlink(missing_ok=True)
    if sha256(destination) != expected:
        destination.unlink(missing_ok=True)
        raise RuntimeError(f"Checksum verification failed for {url}")


def check_members(names):
    for name in names:
        path = Path(name)
        if path.is_absolute() or ".." in path.parts:
            raise RuntimeError("A dependency archive contains an unsafe path.")


def toolchain():
    suffix = ".exe" if os.name == "nt" else ""
    directory = DEPS / ("llvm-mingw-win" if os.name == "nt" else "llvm-mingw")
    compiler = directory / "bin" / f"x86_64-w64-mingw32-clang++{suffix}"
    if compiler.is_file():
        return directory
    if os.name == "nt":
        asset, checksum = LLVM_WINDOWS_ASSET, LLVM_WINDOWS_SHA256
    elif sys.platform == "darwin":
        asset, checksum = LLVM_MAC_ASSET, LLVM_MAC_SHA256
    else:
        raise SystemExit("The pinned Windows cross-compiler currently supports macOS and Windows build hosts.")
    archive = DEPS / asset
    download(LLVM_URL + asset, archive, checksum)
    temporary = DEPS / "llvm-mingw-extract"
    shutil.rmtree(temporary, ignore_errors=True)
    temporary.mkdir(parents=True)
    if asset.endswith(".zip"):
        with zipfile.ZipFile(archive) as package:
            check_members(package.namelist())
            package.extractall(temporary)
    else:
        with tarfile.open(archive, "r:xz") as package:
            check_members(package.getnames())
            package.extractall(temporary)
    roots = list(temporary.iterdir())
    if len(roots) != 1 or not roots[0].is_dir():
        raise RuntimeError("The compiler archive has an unexpected layout.")
    shutil.rmtree(directory, ignore_errors=True)
    roots[0].replace(directory)
    shutil.rmtree(temporary)
    archive.unlink()
    if os.name != "nt":
        for relative in ("aarch64-w64-mingw32", "armv7-w64-mingw32", "i686-w64-mingw32",
                         "lib/aarch64", "lib/armv7", "lib/i686"):
            shutil.rmtree(directory / relative, ignore_errors=True)
        for path in (directory / "bin").iterdir():
            if path.is_file() and any(name in path.name for name in ("aarch64", "arm64ec", "armv7", "i686")):
                path.unlink()
    if not compiler.is_file():
        raise RuntimeError("The pinned Windows compiler did not extract correctly.")
    return directory


def compile_zlib(tools):
    suffix = ".exe" if os.name == "nt" else ""
    compiler = tools / "bin" / f"x86_64-w64-mingw32-clang{suffix}"
    archiver = tools / "bin" / f"x86_64-w64-mingw32-ar{suffix}"
    archive = DEPS / f"zlib-{ZLIB_VERSION}.tar.gz"
    download(ZLIB_URL, archive, ZLIB_SHA256)
    source = WINDOWS / f"zlib-{ZLIB_VERSION}"
    shutil.rmtree(source, ignore_errors=True)
    source.parent.mkdir(parents=True, exist_ok=True)
    with tarfile.open(archive, "r:gz") as package:
        check_members(package.getnames())
        package.extractall(WINDOWS)
    objects = WINDOWS / "zlib-objects"
    shutil.rmtree(objects, ignore_errors=True)
    objects.mkdir()
    names = ["adler32", "crc32", "deflate", "infback", "inffast", "inflate", "inftrees",
             "trees", "zutil", "compress", "uncompr", "gzclose", "gzlib", "gzread", "gzwrite"]
    outputs = []
    for name in names:
        output = objects / f"{name}.o"
        subprocess.run([str(compiler), "-O3", "-DNDEBUG", "-D_LARGEFILE64_SOURCE=1",
                        "-DHAVE_HIDDEN", f"-I{source}", "-c", str(source / f"{name}.c"),
                        "-o", str(output)], check=True)
        outputs.append(output)
    library = WINDOWS / "libz.a"
    library.unlink(missing_ok=True)
    subprocess.run([str(archiver), "rc", str(library), *map(str, outputs)], check=True)
    return source, library


def compile_libraw(tools, zlib_source):
    download_libraw()
    if not LIBRAW_ARCHIVE.is_file() or not MAC_LIBRAW_SOURCE.is_dir():
        raise RuntimeError("The pinned LibRaw source was not prepared.")
    suffix = ".exe" if os.name == "nt" else ""
    compiler = tools / "bin" / f"x86_64-w64-mingw32-clang++{suffix}"
    archiver = tools / "bin" / f"x86_64-w64-mingw32-ar{suffix}"
    source = WINDOWS / f"LibRaw-{LIBRAW_VERSION}"
    shutil.rmtree(source, ignore_errors=True)
    shutil.copytree(MAC_LIBRAW_SOURCE, source,
                    ignore=shutil.ignore_patterns("object", "lib", "bin", "*.dSYM"))
    objects = source / "object"
    objects.mkdir()
    (source / "lib").mkdir()
    rules = []
    pattern = re.compile(r"^object/([^\s]+\.mt\.o):\s+([^\s]+\.cpp)")
    for line in (source / "Makefile.devel").read_text().splitlines():
        match = pattern.match(line)
        if match:
            rules.append(match.groups())
    if len(rules) < 60:
        raise RuntimeError("The LibRaw object list could not be read from its pinned makefile.")
    flags = [str(compiler), "-c", "-DLIBRAW_USE_AUTOPTR", "-DLIBRAW_NODLL", "-DUSE_ZLIB",
             f"-I{source}", f"-I{zlib_source}", "-O3", "-DNDEBUG", "-Wno-overflow",
             "-Wno-unknown-pragmas", "-Wno-reorder-ctor", "-Wno-macro-redefined"]

    def compile_one(rule):
        name, implementation = rule
        output = objects / name
        subprocess.run([*flags, str(source / implementation), "-o", str(output)], check=True,
                       stdout=subprocess.DEVNULL)
        return output

    with ThreadPoolExecutor(max_workers=2) as executor:
        outputs = list(executor.map(compile_one, rules))
    library = source / "lib" / "libraw_r.a"
    subprocess.run([str(archiver), "rc", str(library), *map(str, outputs)], check=True,
                   stdout=subprocess.DEVNULL)
    return source, library


def build_decoder():
    tools = toolchain()
    zlib_source, zlib_library = compile_zlib(tools)
    libraw_source, libraw_library = compile_libraw(tools, zlib_source)
    suffix = ".exe" if os.name == "nt" else ""
    compiler = tools / "bin" / f"x86_64-w64-mingw32-clang++{suffix}"
    output = WINDOWS / "bin" / "quickpreset-raw-decoder.exe"
    output.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([str(compiler), "-std=c++17", "-O3", "-DNDEBUG", "-DLIBRAW_NODLL",
                    f"-I{libraw_source}", str(ROOT / "native/raw/quickpreset_raw_decoder.cpp"),
                    str(ROOT / "native/raw/raw_decoder.cpp"), str(libraw_library), str(zlib_library),
                    "-lws2_32", "-lm", "-static", "-o", str(output)], check=True)
    print(f"Built {output.relative_to(ROOT)} with LibRaw {LIBRAW_VERSION} and zlib {ZLIB_VERSION}.")
    return tools, libraw_source, zlib_source, zlib_library, libraw_library


if __name__ == "__main__":
    build_decoder()
