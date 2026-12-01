#include "png_encoder.h"

#include <array>
#include <cstdint>
#include <cstring>
#include <stdexcept>
#include <string>

#include "zlib.h"

namespace quickpreset::raw {
namespace {
constexpr std::size_t kMaxPngBytes = kMaxDecodedBytes + 16ULL * 1024ULL * 1024ULL;

void append_be32(std::vector<unsigned char> &output, std::uint32_t value) {
  output.push_back(static_cast<unsigned char>(value >> 24));
  output.push_back(static_cast<unsigned char>(value >> 16));
  output.push_back(static_cast<unsigned char>(value >> 8));
  output.push_back(static_cast<unsigned char>(value));
}

void append_chunk(std::vector<unsigned char> &output, const char type[4],
                  const unsigned char *data, std::size_t size) {
  if (size > 0xffffffffULL || output.size() > kMaxPngBytes - size - 12) {
    throw std::runtime_error("The encoded PNG exceeds the output safety limit.");
  }
  append_be32(output, static_cast<std::uint32_t>(size));
  const std::size_t crc_start = output.size();
  output.insert(output.end(), type, type + 4);
  if (size > 0) output.insert(output.end(), data, data + size);
  const uLong crc = crc32(0L, output.data() + crc_start,
                          static_cast<uInt>(size + 4));
  append_be32(output, static_cast<std::uint32_t>(crc));
}

void check_zlib(int result, const char *operation) {
  if (result != Z_OK) {
    throw std::runtime_error(std::string("PNG compression failed during ") + operation + ".");
  }
}
}  // namespace

std::vector<unsigned char> encode_png(const DecodedImage &image) {
  if (image.width == 0 || image.height == 0 ||
      image.width > kMaxOutputPixels || image.height > kMaxOutputPixels / image.width ||
      image.pixels.size() != image.width * image.height * 3) {
    throw std::runtime_error("The decoded image dimensions or pixels are invalid.");
  }

  std::vector<unsigned char> output{137, 80, 78, 71, 13, 10, 26, 10};
  std::array<unsigned char, 13> ihdr{};
  const auto set32 = [&ihdr](std::size_t offset, std::uint32_t value) {
    ihdr[offset] = static_cast<unsigned char>(value >> 24);
    ihdr[offset + 1] = static_cast<unsigned char>(value >> 16);
    ihdr[offset + 2] = static_cast<unsigned char>(value >> 8);
    ihdr[offset + 3] = static_cast<unsigned char>(value);
  };
  set32(0, static_cast<std::uint32_t>(image.width));
  set32(4, static_cast<std::uint32_t>(image.height));
  ihdr[8] = 8;
  ihdr[9] = 2;
  append_chunk(output, "IHDR", ihdr.data(), ihdr.size());

  z_stream stream{};
  check_zlib(deflateInit(&stream, 6), "initialization");
  struct DeflateGuard {
    z_stream *stream;
    ~DeflateGuard() { deflateEnd(stream); }
  } guard{&stream};

  std::array<unsigned char, 64 * 1024> compressed{};
  const std::size_t row_bytes = image.width * 3;
  const unsigned char filter = 0;
  for (std::size_t row = 0; row < image.height; ++row) {
    for (int part = 0; part < 2; ++part) {
      stream.next_in = const_cast<Bytef *>(part == 0 ? &filter : image.pixels.data() + row * row_bytes);
      stream.avail_in = static_cast<uInt>(part == 0 ? 1 : row_bytes);
      while (stream.avail_in > 0) {
        stream.next_out = compressed.data();
        stream.avail_out = static_cast<uInt>(compressed.size());
        check_zlib(deflate(&stream, Z_NO_FLUSH), "row compression");
        const std::size_t produced = compressed.size() - stream.avail_out;
        if (produced > 0) append_chunk(output, "IDAT", compressed.data(), produced);
      }
    }
  }

  int status = Z_OK;
  while (status == Z_OK) {
    stream.next_out = compressed.data();
    stream.avail_out = static_cast<uInt>(compressed.size());
    status = deflate(&stream, Z_FINISH);
    if (status != Z_OK && status != Z_STREAM_END) {
      throw std::runtime_error("PNG compression could not be finalized.");
    }
    const std::size_t produced = compressed.size() - stream.avail_out;
    if (produced > 0) append_chunk(output, "IDAT", compressed.data(), produced);
  }
  append_chunk(output, "IEND", nullptr, 0);
  return output;
}

}  // namespace quickpreset::raw
