#!/usr/bin/env python3
"""Serve the bundled QuickPreset app and its loopback-only RAW decoder."""

import base64
from functools import partial
from html.parser import HTMLParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import threading
from urllib.parse import urljoin, urlparse
from urllib.request import urlopen
import webbrowser

from raw_image_codec import MAX_PPM_BYTES, ppm_to_png


RESOURCE_ROOT = Path(__file__).resolve().parent
WEB_ROOT = RESOURCE_ROOT / "web"
RAW_DECODER = RESOURCE_ROOT / "quickpreset-raw-decoder"
MAX_INPUT_BYTES = 150 * 1024 * 1024
DECODER_TIMEOUT_SECONDS = 120


class PreviewHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, _format, *_args):
        return

    def respond(self, status, body, content_type="text/plain; charset=utf-8", headers=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def respond_error(self, status, message):
        bounded = message.strip()[-1200:] or "The RAW file could not be decoded."
        self.respond(status, bounded.encode("utf-8", "replace"))

    def do_GET(self):
        if urlparse(self.path).path == "/api/raw-status":
            available = RAW_DECODER.is_file() and os.access(RAW_DECODER, os.X_OK)
            payload = {
                "available": available,
                "decoder": "LibRaw 0.22.3" if available else None,
                "message": None if available else "The bundled LibRaw decoder is missing.",
            }
            self.respond(200, json.dumps(payload).encode("utf-8"), "application/json")
            return
        super().do_GET()

    def do_POST(self):
        if urlparse(self.path).path != "/api/decode-raw":
            self.respond_error(404, "This local API endpoint does not exist.")
            return
        if self.client_address[0] != "127.0.0.1":
            self.respond_error(403, "RAW decoding is only available on this device.")
            return
        expected_origin = f"http://127.0.0.1:{self.server.server_port}"
        origin = self.headers.get("Origin")
        if origin is not None and origin != expected_origin:
            self.respond_error(403, "The decoding request came from an untrusted origin.")
            return
        if not RAW_DECODER.is_file() or not os.access(RAW_DECODER, os.X_OK):
            self.respond_error(503, "The bundled LibRaw decoder is missing. Rebuild the Mac app.")
            return
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            length = 0
        if length <= 0:
            self.respond_error(400, "The RAW request is empty or has no valid content length.")
            return
        if length > MAX_INPUT_BYTES:
            self.respond_error(413, "This RAW file is over 150 MB. Choose a smaller file for the prototype.")
            return
        payload = self.rfile.read(length)
        if len(payload) != length:
            self.respond_error(400, "The RAW upload ended before the complete file arrived.")
            return

        try:
            completed = subprocess.run(
                [str(RAW_DECODER)],
                input=payload,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                timeout=DECODER_TIMEOUT_SECONDS,
                check=False,
            )
        except subprocess.TimeoutExpired:
            self.respond_error(504, "RAW decoding took over 120 seconds and was stopped. Try a smaller file.")
            return
        except OSError as error:
            self.respond_error(503, f"The RAW decoder could not start: {error}")
            return

        diagnostics = completed.stderr.decode("utf-8", "replace").strip()
        if completed.returncode != 0:
            message = diagnostics.splitlines()[-1] if diagnostics else "LibRaw could not decode this file."
            self.respond_error(422, message)
            return
        if not completed.stdout or len(completed.stdout) > MAX_PPM_BYTES:
            self.respond_error(502, "LibRaw returned empty or excessively large decoded data.")
            return

        metadata = {}
        for line in reversed(diagnostics.splitlines()):
            try:
                candidate = json.loads(line)
                if isinstance(candidate, dict):
                    metadata = candidate
                    break
            except json.JSONDecodeError:
                continue
        try:
            png = ppm_to_png(completed.stdout)
        except (ValueError, MemoryError, OverflowError) as error:
            self.respond_error(502, f"The decoded image could not be converted: {error}")
            return
        encoded_metadata = base64.b64encode(json.dumps(metadata, ensure_ascii=False).encode("utf-8")).decode("ascii")
        self.respond(200, png, "image/png", {"X-QuickPreset-Raw-Metadata": encoded_metadata})


class AssetParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.assets = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "script" and attributes.get("src"):
            self.assets.append(attributes["src"])
        if tag == "link" and attributes.get("href"):
            self.assets.append(attributes["href"])


def create_server():
    handler = partial(PreviewHandler, directory=str(WEB_ROOT))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    server.daemon_threads = True
    return server


def verify(server, url):
    with urlopen(url, timeout=10) as response:
        html = response.read().decode("utf-8")
        if response.status != 200 or "QuickPreset" not in html:
            raise RuntimeError("The bundled editor entry point did not verify correctly.")

    parser = AssetParser()
    parser.feed(html)
    checked = 0
    for asset in sorted(set(parser.assets)):
        asset_url = urljoin(url, asset)
        parsed = urlparse(asset_url)
        if parsed.hostname != "127.0.0.1":
            continue
        with urlopen(asset_url, timeout=10) as response:
            if response.status != 200:
                raise RuntimeError(f"Bundled asset failed to load: {asset}")
            response.read()
        checked += 1
    with urlopen(urljoin(url, "/api/raw-status"), timeout=10) as response:
        status = json.loads(response.read().decode("utf-8"))
        if response.status != 200 or not status.get("available"):
            raise RuntimeError("The bundled LibRaw decoder did not verify correctly.")
    print(f"QuickPreset Preview verified: entry point, {checked} bundled assets, and LibRaw loaded.")


def main():
    if not WEB_ROOT.is_dir():
        raise SystemExit("The bundled web application is missing.")

    server = create_server()
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    url = f"http://127.0.0.1:{server.server_port}/"
    stop_event = threading.Event()

    def stop(_signum=None, _frame=None):
        if not stop_event.is_set():
            stop_event.set()
            server.shutdown()

    try:
        if "--verify" in sys.argv:
            verify(server, url)
            return

        signal.signal(signal.SIGINT, stop)
        signal.signal(signal.SIGTERM, stop)

        if "--serve-only" in sys.argv:
            parent_pid = os.getppid()

            def watch_parent():
                while not stop_event.wait(0.5):
                    if os.getppid() != parent_pid:
                        stop()
                        return

            threading.Thread(target=watch_parent, daemon=True).start()

        if "--print-url" in sys.argv:
            print(url, flush=True)
        if "--serve-only" not in sys.argv:
            webbrowser.open(url, new=1, autoraise=True)
        while thread.is_alive():
            thread.join(0.5)
    finally:
        stop()
        thread.join(timeout=5)
        server.server_close()


if __name__ == "__main__":
    main()
