#!/usr/bin/env python3
"""Verify that the packaged loopback helper exits when its parent dies."""

from pathlib import Path
from urllib.request import urlopen
import os
import signal
import subprocess
import time

ROOT = Path(__file__).resolve().parents[1]
LAUNCHER = ROOT / "release" / "QuickPreset.app" / "Contents" / "Resources" / "macos_preview_launcher.py"


def main():
    parent = subprocess.Popen(
        ["/bin/bash", "-c", f'"/usr/bin/python3" "{LAUNCHER}" --serve-only --print-url & child=$!; echo "CHILD:$child"; wait "$child"'],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    child_pid = None
    try:
        assert parent.stdout is not None
        child_line = parent.stdout.readline().strip()
        url = parent.stdout.readline().strip()
        if not child_line.startswith("CHILD:") or not url.startswith("http://127.0.0.1:"):
            raise RuntimeError(f"Unexpected helper startup: {child_line!r} {url!r}")
        child_pid = int(child_line.split(":", 1)[1])
        with urlopen(url, timeout=3) as response:
            if response.status != 200:
                raise RuntimeError("Packaged app entry point was not reachable.")

        os.kill(parent.pid, signal.SIGKILL)
        parent.wait(timeout=3)
        deadline = time.monotonic() + 4
        stopped = False
        while time.monotonic() < deadline:
            try:
                urlopen(url, timeout=0.25).close()
            except OSError:
                stopped = True
                break
            time.sleep(0.2)
        if not stopped:
            raise RuntimeError("The helper stayed reachable after its parent was killed.")
        print("Native lifecycle passed: orphaned helper shut down and closed its loopback port.")
    finally:
        if parent.poll() is None:
            parent.kill()
            parent.wait(timeout=3)
        if child_pid is not None:
            try:
                os.kill(child_pid, signal.SIGTERM)
            except ProcessLookupError:
                pass


if __name__ == "__main__":
    main()
