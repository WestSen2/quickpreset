"""Strict P6 PPM parsing and dependency-free RGB PNG encoding."""

from pathlib import Path
import struct
import zlib


MAX_PIXELS = 120_000_000
MAX_PPM_BYTES = MAX_PIXELS * 3 + 128


def _token(data, position):
    while position < len(data):
        if data[position] in b" \t\r\n":
            position += 1
        elif data[position] == ord("#"):
            newline = data.find(b"\n", position)
            position = len(data) if newline < 0 else newline + 1
        else:
            break
    start = position
    while position < len(data) and data[position] not in b" \t\r\n#":
        position += 1
    if start == position:
        raise ValueError("The PPM header is incomplete.")
    return data[start:position], position


def parse_ppm(data):
    """Return width, height, and packed 8-bit RGB pixels from a strict P6 image."""
    if len(data) > MAX_PPM_BYTES:
        raise ValueError("The decoded image exceeds the output safety limit.")
    magic, position = _token(data, 0)
    if magic != b"P6":
        raise ValueError("The decoder did not return a P6 RGB image.")
    width_token, position = _token(data, position)
    height_token, position = _token(data, position)
    maximum_token, position = _token(data, position)
    try:
        width = int(width_token)
        height = int(height_token)
        maximum = int(maximum_token)
    except ValueError as error:
        raise ValueError("The PPM dimensions are invalid.") from error
    if width <= 0 or height <= 0 or width * height > MAX_PIXELS:
        raise ValueError("The decoded dimensions exceed the 120 megapixel safety limit.")
    if maximum != 255:
        raise ValueError("Only 8-bit RGB decoder output is supported.")
    if position >= len(data) or data[position] not in b" \t\r\n":
        raise ValueError("The PPM pixel data is missing.")
    position += 1
    expected = width * height * 3
    pixels = data[position:]
    if len(pixels) != expected:
        raise ValueError("The PPM pixel data has an inconsistent length.")
    return width, height, pixels


def _chunk(kind, payload):
    checksum = zlib.crc32(kind)
    checksum = zlib.crc32(payload, checksum) & 0xFFFFFFFF
    return struct.pack(">I", len(payload)) + kind + payload + struct.pack(">I", checksum)


def ppm_to_png(data):
    """Convert a P6 PPM byte string to an RGB PNG using only the standard library."""
    width, height, pixels = parse_ppm(data)
    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    compressor = zlib.compressobj(level=6)
    compressed = []
    stride = width * 3
    for row in range(height):
        start = row * stride
        part = compressor.compress(b"\x00" + pixels[start:start + stride])
        if part:
            compressed.append(part)
    compressed.append(compressor.flush())
    return b"".join([
        b"\x89PNG\r\n\x1a\n",
        _chunk(b"IHDR", header),
        _chunk(b"IDAT", b"".join(compressed)),
        _chunk(b"IEND", b""),
    ])


def convert_file(source, destination):
    """Small command-line utility used by local decoder verification."""
    output = ppm_to_png(Path(source).read_bytes())
    Path(destination).write_bytes(output)
    return len(output)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source")
    parser.add_argument("destination")
    arguments = parser.parse_args()
    convert_file(arguments.source, arguments.destination)
