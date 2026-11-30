#!/usr/bin/env python3
"""Verify RAW decoding, image conversion, and the loopback decoder API."""

import base64
import http.client
import json
from pathlib import Path
import struct
import subprocess
import sys
import threading
import unittest
import zlib


ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / "scripts"
sys.path.insert(0, str(SCRIPTS))

import macos_preview_launcher as launcher  # noqa: E402
from raw_image_codec import parse_ppm, ppm_to_png  # noqa: E402


DECODER = ROOT / "build" / "bin" / "quickpreset-raw-decoder"
FIXTURES = ROOT / "fixtures" / "canon"
REAL_SAMPLES = [
    ("canon_eos_m50_02.cr3", "EOS M50", 6024, 4020),
    ("RAW_CANON_6D.CR2", "EOS 6D", 3670, 5496),
    ("RAW_CANON_EOS_60D_V108_HORIZONTAL.CR2", "EOS 60D", 5202, 3464),
    ("RAW_CANON_EOS_60D_V108_VERTICAL.CR2", "EOS 60D", 3464, 5202),
]


class ImageCodecTests(unittest.TestCase):
    def test_tiny_ppm_converts_to_png_with_identical_pixels(self):
        pixels = bytes([255, 0, 0, 0, 255, 0])
        ppm = b"P6\n2 1\n255\n" + pixels
        self.assertEqual(parse_ppm(ppm), (2, 1, pixels))
        png = ppm_to_png(ppm)
        self.assertTrue(png.startswith(b"\x89PNG\r\n\x1a\n"))
        self.assertEqual(struct.unpack(">II", png[16:24]), (2, 1))
        idat_length = struct.unpack(">I", png[33:37])[0]
        idat = png[41:41 + idat_length]
        self.assertEqual(zlib.decompress(idat), b"\x00" + pixels)

    def test_invalid_ppm_is_rejected(self):
        for data in [b"", b"P5\n1 1\n255\n\x00", b"P6\n1 1\n255\n", b"P6\n1 1\n65535\n\x00\x00\x00"]:
            with self.subTest(data=data), self.assertRaises(ValueError):
                parse_ppm(data)


@unittest.skipUnless(DECODER.is_file(), "Build the native decoder with scripts/build_raw_decoder.py")
class DecoderTests(unittest.TestCase):
    def decode(self, path):
        return subprocess.run(
            [str(DECODER)],
            input=path.read_bytes(),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=60,
            check=False,
        )

    def test_corrupt_raw_input_fails_without_image_output(self):
        completed = subprocess.run(
            [str(DECODER)],
            input=b"This is not a Canon RAW file",
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=10,
            check=False,
        )
        self.assertNotEqual(completed.returncode, 0)
        self.assertEqual(completed.stdout, b"")
        self.assertIn(b"QuickPreset RAW decoder", completed.stderr)

    def test_real_canon_cr2_and_cr3_samples(self):
        for filename, model, width, height in REAL_SAMPLES:
            path = FIXTURES / filename
            if not path.is_file():
                self.skipTest(f"Private Canon fixture is not present: {filename}")
            with self.subTest(filename=filename):
                completed = self.decode(path)
                self.assertEqual(completed.returncode, 0, completed.stderr.decode("utf-8", "replace"))
                actual_width, actual_height, pixels = parse_ppm(completed.stdout)
                self.assertEqual((actual_width, actual_height), (width, height))
                self.assertEqual(len(pixels), width * height * 3)
                self.assertGreater(len(set(pixels[::3001])), 20, "Decoded output should contain real color variation")
                metadata = json.loads(completed.stderr.decode("utf-8").splitlines()[-1])
                self.assertEqual(metadata["make"], "Canon")
                self.assertEqual(metadata["model"], model)
                self.assertTrue(metadata["decoder"].startswith("LibRaw 0.22.3"))


@unittest.skipUnless(DECODER.is_file(), "Build the native decoder with scripts/build_raw_decoder.py")
class DecoderApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        launcher.RAW_DECODER = DECODER
        cls.server = launcher.create_server()
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.port = cls.server.server_port

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=5)

    def request(self, method, path, body=None, headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=120)
        connection.request(method, path, body=body, headers=headers or {})
        response = connection.getresponse()
        data = response.read()
        result = (response.status, dict(response.getheaders()), data)
        connection.close()
        return result

    def test_status_and_request_safeguards(self):
        status, _, body = self.request("GET", "/api/raw-status")
        self.assertEqual(status, 200)
        self.assertTrue(json.loads(body)["available"])

        status, _, body = self.request("POST", "/api/decode-raw", b"not raw", {"Origin": "https://example.com"})
        self.assertEqual(status, 403)
        self.assertIn(b"untrusted origin", body)

        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        connection.putrequest("POST", "/api/decode-raw")
        connection.putheader("Content-Length", str(launcher.MAX_INPUT_BYTES + 1))
        connection.endheaders()
        response = connection.getresponse()
        self.assertEqual(response.status, 413)
        response.read()
        connection.close()

        status, _, body = self.request("POST", "/api/decode-raw", b"not raw")
        self.assertEqual(status, 422)
        self.assertIn(b"QuickPreset RAW decoder", body)

    def test_cr3_decodes_through_loopback_api(self):
        path = FIXTURES / "canon_eos_m50_02.cr3"
        if not path.is_file():
            self.skipTest("Private M50 CR3 fixture is not present")
        status, headers, body = self.request(
            "POST",
            "/api/decode-raw",
            path.read_bytes(),
            {"Content-Type": "application/octet-stream"},
        )
        self.assertEqual(status, 200, body[-1200:].decode("utf-8", "replace"))
        self.assertTrue(body.startswith(b"\x89PNG\r\n\x1a\n"))
        self.assertEqual(struct.unpack(">II", body[16:24]), (6024, 4020))
        metadata = json.loads(base64.b64decode(headers["X-QuickPreset-Raw-Metadata"]))
        self.assertEqual(metadata["model"], "EOS M50")


if __name__ == "__main__":
    unittest.main(verbosity=2)
