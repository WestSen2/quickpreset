#include <algorithm>
#include <array>
#include <cstdio>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

#include "libraw/libraw.h"

namespace {
constexpr std::size_t kMaxInputBytes = 150ULL * 1024ULL * 1024ULL;
constexpr std::size_t kMaxOutputPixels = 120ULL * 1000ULL * 1000ULL;

std::vector<unsigned char> read_input() {
  std::vector<unsigned char> input;
  std::array<unsigned char, 64 * 1024> chunk{};
  while (true) {
    const std::size_t count = std::fread(chunk.data(), 1, chunk.size(), stdin);
    if (count > 0) {
      if (input.size() > kMaxInputBytes - count) {
        throw std::runtime_error("The RAW file exceeds the 150 MB input limit.");
      }
      input.insert(input.end(), chunk.begin(), chunk.begin() + count);
    }
    if (count < chunk.size()) {
      if (std::ferror(stdin)) {
        throw std::runtime_error("The RAW file could not be read.");
      }
      break;
    }
  }
  if (input.empty()) {
    throw std::runtime_error("The RAW file is empty.");
  }
  return input;
}

void check_libraw(int result, const char *operation) {
  if (result != LIBRAW_SUCCESS) {
    throw std::runtime_error(std::string(operation) + ": " + libraw_strerror(result));
  }
}

std::string json_escape(const char *value) {
  std::string escaped;
  if (value == nullptr) return escaped;
  for (const unsigned char character : std::string(value)) {
    switch (character) {
      case '\"': escaped += "\\\""; break;
      case '\\': escaped += "\\\\"; break;
      case '\b': escaped += "\\b"; break;
      case '\f': escaped += "\\f"; break;
      case '\n': escaped += "\\n"; break;
      case '\r': escaped += "\\r"; break;
      case '\t': escaped += "\\t"; break;
      default:
        if (character < 0x20) {
          constexpr char digits[] = "0123456789abcdef";
          escaped += "\\u00";
          escaped += digits[(character >> 4) & 0x0f];
          escaped += digits[character & 0x0f];
        } else {
          escaped += static_cast<char>(character);
        }
    }
  }
  return escaped;
}
}  // namespace

int main() {
  try {
    const std::vector<unsigned char> input = read_input();
    LibRaw raw;
    check_libraw(raw.open_buffer(input.data(), input.size()), "Opening RAW data");

    raw.imgdata.params.use_camera_wb = 1;
    raw.imgdata.params.output_bps = 8;
    raw.imgdata.params.output_color = 1;

    check_libraw(raw.unpack(), "Unpacking RAW data");
    check_libraw(raw.dcraw_process(), "Processing RAW data");

    int error_code = LIBRAW_SUCCESS;
    std::unique_ptr<libraw_processed_image_t, decltype(&LibRaw::dcraw_clear_mem)>
        image(raw.dcraw_make_mem_image(&error_code), &LibRaw::dcraw_clear_mem);
    if (!image) {
      check_libraw(error_code, "Creating the decoded image");
      throw std::runtime_error("Creating the decoded image returned no data.");
    }
    if (image->type != LIBRAW_IMAGE_BITMAP || image->colors != 3 || image->bits != 8) {
      throw std::runtime_error("LibRaw returned an unsupported decoded pixel format.");
    }
    if (image->width == 0 || image->height == 0) {
      throw std::runtime_error("LibRaw returned an empty image.");
    }

    const std::size_t width = image->width;
    const std::size_t height = image->height;
    if (width > kMaxOutputPixels || height > kMaxOutputPixels / width) {
      throw std::runtime_error("The decoded image exceeds the 120 megapixel safety limit.");
    }
    const std::size_t expected_size = width * height * 3;
    if (expected_size != image->data_size) {
      throw std::runtime_error("LibRaw returned an inconsistent decoded image size.");
    }

    std::fprintf(stdout, "P6\n%zu %zu\n255\n", width, height);
    if (std::fwrite(image->data, 1, image->data_size, stdout) != image->data_size ||
        std::fflush(stdout) != 0) {
      throw std::runtime_error("The decoded image could not be written.");
    }

    const std::string decoder = json_escape(LibRaw::version());
    const std::string make = json_escape(raw.imgdata.idata.make);
    const std::string model = json_escape(raw.imgdata.idata.model);
    std::fprintf(stderr,
                 "{\"decoder\":\"LibRaw %s\",\"make\":\"%s\",\"model\":\"%s\","
                 "\"width\":%zu,\"height\":%zu,\"orientation\":%d}\n",
                 decoder.c_str(), make.c_str(), model.c_str(), width, height,
                 raw.imgdata.sizes.flip);
    return 0;
  } catch (const std::exception &error) {
    std::fprintf(stderr, "QuickPreset RAW decoder: %s\n", error.what());
    return 1;
  } catch (...) {
    std::fprintf(stderr, "QuickPreset RAW decoder: an unknown decoding error occurred.\n");
    return 1;
  }
}
