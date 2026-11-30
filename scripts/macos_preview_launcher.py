#!/usr/bin/env python3
"""Serve the bundled QuickPreset production build on loopback and open it."""

from functools import partial
from html.parser import HTMLParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.request import urlopen
import os
import signal
import sys
import threading
import time
import webbrowser


WEB_ROOT = Path(__file__).resolve().parent / "web"


class PreviewHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, _format, *_args):
        return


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
    print(f"QuickPreset Preview verified: entry point and {checked} bundled assets loaded.")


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
