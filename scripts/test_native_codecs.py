#!/usr/bin/env python3
"""Run host-independent PNG encoding checks and validate every PNG chunk."""

from pathlib import Path
import binascii
import struct
import subprocess
import tempfile
import zlib

ROOT = Path(__file__).resolve().parents[1]
SIGNATURE = b"\x89PNG\r\n\x1a\n"
EXPECTED = bytes([0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 255, 255, 255, 255])


def main():
    with tempfile.TemporaryDirectory(prefix="quickpreset-codec-") as directory:
        directory = Path(directory)
        executable = directory / "png_encoder_test"
        output = directory / "pixels.png"
        subprocess.run(["clang++", "-std=c++17", "-O2", f"-I{ROOT / 'native/raw'}",
                        str(ROOT / "native/raw/png_encoder.cpp"),
                        str(ROOT / "native/raw/png_encoder_test.cpp"), "-lz",
                        "-o", str(executable)], check=True)
        subprocess.run([str(executable), str(output)], check=True)
        data = output.read_bytes()
        assert data.startswith(SIGNATURE)
        position = len(SIGNATURE)
        compressed = bytearray()
        dimensions = None
        chunks = 0
        while position < len(data):
            length = struct.unpack(">I", data[position:position + 4])[0]
            kind = data[position + 4:position + 8]
            payload = data[position + 8:position + 8 + length]
            checksum = struct.unpack(">I", data[position + 8 + length:position + 12 + length])[0]
            assert checksum == binascii.crc32(kind + payload) & 0xffffffff
            if kind == b"IHDR":
                dimensions = struct.unpack(">IIBBBBB", payload)
            if kind == b"IDAT":
                compressed.extend(payload)
            chunks += 1
            position += length + 12
        assert position == len(data)
        assert dimensions == (2, 2, 8, 2, 0, 0, 0)
        assert zlib.decompress(compressed) == EXPECTED
        assert chunks >= 4
    print("Native PNG tests passed: RGB pixels, dimensions, chunk CRCs, compression, and invalid-input rejection.")


if __name__ == "__main__":
    main()
