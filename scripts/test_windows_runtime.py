#!/usr/bin/env python3
"""Exercise the Windows decoder CLI and loopback API on a real Windows host."""

import base64
import hashlib
import http.client
import json
import os
from pathlib import Path
import queue
import subprocess
import tempfile
import threading
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
APP_DIR = ROOT / "release" / "QuickPreset-Windows-x64"
SAMPLES = [
    ("https://www.rawsamples.ch/raws/canon/RAW_CANON_6D.CR2", "sample.cr2",
     "fec7395a77d608a2700a4342fb933e6d600d2c22e2f6f88fbd06918cbaba00dc", (3670, 5496)),
    ("https://raw.githubusercontent.com/lclevy/canon_cr3/master/samples/canon_eos_m50_02.cr3", "sample.cr3",
     "850e4c292fb98f32c29fe5d041ad8c8020348ee95690fbba9c680fee7dd12576", (6024, 4020)),
]


def download(url, path, expected):
    with urllib.request.urlopen(url, timeout=120) as response, path.open("wb") as output:
        while True:
            chunk = response.read(1024 * 1024)
            if not chunk:
                break
            output.write(chunk)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if digest != expected:
        raise RuntimeError(f"Sample checksum mismatch: {url}")


def check_cli(data, expected_dimensions):
    decoder = APP_DIR / "quickpreset-raw-decoder.exe"
    completed = subprocess.run([str(decoder)], input=data, capture_output=True, timeout=120)
    assert completed.returncode == 0, completed.stderr.decode("utf-8", "replace")
    header_end = completed.stdout.index(b"\n255\n") + 5
    header = completed.stdout[:header_end].decode("ascii")
    parts = header.split()
    assert parts[0] == "P6" and parts[3] == "255"
    width, height = int(parts[1]), int(parts[2])
    assert (width, height) == expected_dimensions
    assert len(completed.stdout) - header_end == width * height * 3
    metadata = json.loads(completed.stderr.decode("utf-8").strip().splitlines()[-1])
    assert metadata["decoder"].startswith("LibRaw 0.22.3")
    assert metadata["make"] == "Canon"
    print(f"CLI passed: {expected_dimensions[0]} x {expected_dimensions[1]}, exact binary PPM payload.")


def start_app():
    process = subprocess.Popen([str(APP_DIR / "QuickPreset.exe"), "--serve-only"],
                               stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    lines = queue.Queue()
    threading.Thread(target=lambda: lines.put(process.stdout.readline()), daemon=True).start()
    try:
        url = lines.get(timeout=20).strip()
    except queue.Empty as error:
        process.terminate()
        raise RuntimeError("The Windows loopback server did not print its URL.") from error
    if not url.startswith("http://127.0.0.1:"):
        process.terminate()
        raise RuntimeError(f"Unexpected local server URL: {url}")
    return process, url


def request(url, method="GET", path="/", body=None, headers=None):
    from urllib.parse import urlsplit
    parsed = urlsplit(url)
    connection = http.client.HTTPConnection(parsed.hostname, parsed.port, timeout=150)
    connection.request(method, path, body=body, headers=headers or {})
    response = connection.getresponse()
    data = response.read()
    result = (response.status, {name.lower(): value for name, value in response.getheaders()}, data)
    connection.close()
    return result


def main():
    if os.name != "nt":
        raise SystemExit("Windows runtime tests must run on a Windows host.")
    with tempfile.TemporaryDirectory(prefix="quickpreset-windows-") as directory:
        directory = Path(directory)
        samples = []
        for url, name, checksum, dimensions in SAMPLES:
            path = directory / name
            download(url, path, checksum)
            data = path.read_bytes()
            check_cli(data, dimensions)
            samples.append((data, dimensions))
        process, url = start_app()
        try:
            status, _, body = request(url, path="/api/raw-status")
            assert status == 200 and json.loads(body)["available"] is True
            status, headers, body = request(url)
            assert status == 200 and b"QuickPreset" in body
            assert headers["content-type"].startswith("text/html")
            assert request(url, path="/%2e%2e/QuickPreset.exe")[0] == 403
            assert request(url, method="POST", path="/api/decode-raw", body=b"bad",
                           headers={"Origin": "http://example.com", "Content-Length": "3"})[0] == 403
            assert request(url, method="POST", path="/api/decode-raw", body=b"not raw",
                           headers={"Content-Length": "7"})[0] == 422
            assert request(url, method="POST", path="/api/decode-raw", body=b"",
                           headers={"Content-Length": str(151 * 1024 * 1024)})[0] == 413
            for data, dimensions in samples:
                status, headers, png = request(url, method="POST", path="/api/decode-raw", body=data,
                                               headers={"Content-Type": "application/octet-stream",
                                                        "Content-Length": str(len(data))})
                assert status == 200, png.decode("utf-8", "replace")
                assert png.startswith(b"\x89PNG\r\n\x1a\n")
                metadata = json.loads(base64.b64decode(headers["x-quickpreset-raw-metadata"]))
                assert (metadata["width"], metadata["height"]) == dimensions
                print(f"Loopback PNG passed: {dimensions[0]} x {dimensions[1]}, {len(png):,} bytes.")
        finally:
            process.terminate()
            process.wait(timeout=15)
    print("Windows runtime tests passed: CR2/CR3 CLI, PNG API, metadata, origin checks, traversal, and size limits.")


if __name__ == "__main__":
    main()
