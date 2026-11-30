#!/usr/bin/env python3
"""Build a double-clickable macOS preview app for the current QuickPreset build."""

from pathlib import Path
import plistlib
import shutil
import stat
import subprocess


ROOT = Path(__file__).resolve().parents[1]
RELEASE = ROOT / "release"
APP_NAME = "QuickPreset Preview.app"
APP = RELEASE / APP_NAME
CONTENTS = APP / "Contents"
MACOS = CONTENTS / "MacOS"
RESOURCES = CONTENTS / "Resources"
EXECUTABLE = MACOS / "QuickPresetPreview"
ZIP = RELEASE / "QuickPreset-macOS-Preview.zip"


def main():
    subprocess.run(["npm", "run", "build"], cwd=ROOT, check=True)

    if APP.exists():
        shutil.rmtree(APP)
    MACOS.mkdir(parents=True)
    RESOURCES.mkdir(parents=True)

    shutil.copytree(ROOT / "dist", RESOURCES / "web")
    launcher = RESOURCES / "macos_preview_launcher.py"
    shutil.copy2(ROOT / "scripts" / "macos_preview_launcher.py", launcher)

    EXECUTABLE.write_text(
        '#!/bin/sh\n'
        'HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)\n'
        'exec /usr/bin/python3 "$HERE/../Resources/macos_preview_launcher.py" "$@"\n',
        encoding="utf-8",
    )
    EXECUTABLE.chmod(EXECUTABLE.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)

    info = {
        "CFBundleName": "QuickPreset Preview",
        "CFBundleDisplayName": "QuickPreset Preview",
        "CFBundleIdentifier": "com.westsen2.quickpreset.preview",
        "CFBundleExecutable": "QuickPresetPreview",
        "CFBundlePackageType": "APPL",
        "CFBundleShortVersionString": "0.1.0",
        "CFBundleVersion": "0.1.0",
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
