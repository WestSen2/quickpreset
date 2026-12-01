#!/usr/bin/env python3
"""Build the project-local LibRaw decoder used by the Mac desktop app."""

from pathlib import Path
import hashlib
import shutil
import subprocess
import tarfile
import urllib.request


ROOT = Path(__file__).resolve().parents[1]
BUILD_DIR = ROOT / "build"
DEPS_DIR = BUILD_DIR / "deps"
VERSION = "0.22.3"
ARCHIVE = DEPS_DIR / f"LibRaw-{VERSION}.tar.gz"
SOURCE_DIR = DEPS_DIR / f"LibRaw-{VERSION}"
LIBRARY = SOURCE_DIR / "lib" / "libraw_r.a"
DECODER = BUILD_DIR / "bin" / "quickpreset-raw-decoder"
URL = f"https://github.com/LibRaw/LibRaw/archive/refs/tags/{VERSION}.tar.gz"
SHA256 = "7edf96c5b70cff88980a02ab0fc8af125cb6a4a377985573c654439d9d02355c"


def verify_archive():
    digest = hashlib.sha256(ARCHIVE.read_bytes()).hexdigest()
    if digest != SHA256:
        ARCHIVE.unlink(missing_ok=True)
        raise RuntimeError("The LibRaw archive checksum did not match the pinned release.")


def download_source():
    DEPS_DIR.mkdir(parents=True, exist_ok=True)
    if not ARCHIVE.exists():
        temporary = ARCHIVE.with_suffix(".tar.gz.part")
        try:
            with urllib.request.urlopen(URL, timeout=60) as response, temporary.open("wb") as output:
                shutil.copyfileobj(response, output)
            temporary.replace(ARCHIVE)
        finally:
            temporary.unlink(missing_ok=True)
    verify_archive()

    if not SOURCE_DIR.is_dir():
        with tarfile.open(ARCHIVE, "r:gz") as archive:
            for member in archive.getmembers():
                path = Path(member.name)
                if path.is_absolute() or ".." in path.parts or not path.parts or path.parts[0] != SOURCE_DIR.name:
                    raise RuntimeError("The LibRaw archive contains an unsafe path.")
            archive.extractall(DEPS_DIR)


def main():
    if shutil.which("clang++") is None or shutil.which("make") is None:
        raise SystemExit("Xcode Command Line Tools with clang++ and make are required to build the RAW decoder.")

    download_source()
    subprocess.run(
        ["make", "-f", "Makefile.devel", "library", "CXX=clang++", "CC=clang", "-j2"],
        cwd=SOURCE_DIR,
        check=True,
    )
    if not LIBRARY.is_file():
        raise RuntimeError("LibRaw did not produce the expected static library.")

    DECODER.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "clang++",
            "-std=c++17",
            "-O3",
            "-DNDEBUG",
            f"-I{SOURCE_DIR}",
            str(ROOT / "native" / "raw" / "quickpreset_raw_decoder.cpp"),
            str(ROOT / "native" / "raw" / "raw_decoder.cpp"),
            str(LIBRARY),
            "-lz",
            "-lm",
            "-pthread",
            "-o",
            str(DECODER),
        ],
        cwd=ROOT,
        check=True,
    )
    print(f"Built {DECODER.relative_to(ROOT)} with LibRaw {VERSION}.")


if __name__ == "__main__":
    main()
