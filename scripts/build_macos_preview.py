#!/usr/bin/env python3
"""Build a native-window macOS QuickPreset prototype."""

from pathlib import Path
import plistlib
import shutil
import subprocess


ROOT = Path(__file__).resolve().parents[1]
RELEASE = ROOT / "release"
APP_NAME = "QuickPreset.app"
APP = RELEASE / APP_NAME
CONTENTS = APP / "Contents"
MACOS = CONTENTS / "MacOS"
RESOURCES = CONTENTS / "Resources"
EXECUTABLE = MACOS / "QuickPreset"
ZIP = RELEASE / "QuickPreset-macOS-Prototype.zip"


def main():
    subprocess.run(["npm", "run", "build"], cwd=ROOT, check=True)

    if APP.exists():
        shutil.rmtree(APP)
    MACOS.mkdir(parents=True)
    RESOURCES.mkdir(parents=True)

    shutil.copytree(ROOT / "dist", RESOURCES / "web")
    launcher = RESOURCES / "macos_preview_launcher.py"
    shutil.copy2(ROOT / "scripts" / "macos_preview_launcher.py", launcher)

    subprocess.run([
        "swiftc",
        "-parse-as-library",
        "-O",
        "-framework", "Cocoa",
        "-framework", "WebKit",
        str(ROOT / "native" / "macos" / "QuickPresetApp.swift"),
        "-o", str(EXECUTABLE),
    ], cwd=ROOT, check=True)

    info = {
        "CFBundleName": "QuickPreset",
        "CFBundleDisplayName": "QuickPreset",
        "CFBundleIdentifier": "com.westsen2.quickpreset.prototype",
        "CFBundleExecutable": "QuickPreset",
        "CFBundlePackageType": "APPL",
        "CFBundleShortVersionString": "0.2.0",
        "CFBundleVersion": "0.2.0",
        "LSMinimumSystemVersion": "11.0",
        "NSHighResolutionCapable": True,
    }
    with (CONTENTS / "Info.plist").open("wb") as handle:
        plistlib.dump(info, handle)

    subprocess.run(["/usr/bin/python3", str(launcher), "--verify"], check=True)

    if ZIP.exists():
        ZIP.unlink()
    shutil.make_archive(str(ZIP.with_suffix("")), "zip", root_dir=RELEASE, base_dir=APP_NAME)

    print(f"App: {APP}")
    print(f"Zip: {ZIP}")


if __name__ == "__main__":
    main()
