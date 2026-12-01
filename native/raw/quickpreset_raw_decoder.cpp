#include <array>
#include <cstdio>
#include <stdexcept>
#include <vector>

#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif

#include "raw_decoder.h"

namespace {
std::vector<unsigned char> read_input() {
  std::vector<unsigned char> input;
  std::array<unsigned char, 64 * 1024> chunk{};
  while (true) {
    const std::size_t count = std::fread(chunk.data(), 1, chunk.size(), stdin);
    if (count > 0) {
      if (input.size() > quickpreset::raw::kMaxInputBytes - count) {
        throw std::runtime_error("The RAW file exceeds the 150 MB input limit.");
      }
      input.insert(input.end(), chunk.begin(), chunk.begin() + count);
    }
    if (count < chunk.size()) {
      if (std::ferror(stdin)) throw std::runtime_error("The RAW file could not be read.");
      break;
    }
  }
  if (input.empty()) throw std::runtime_error("The RAW file is empty.");
  return input;
}
}  // namespace

int main() {
  try {
#ifdef _WIN32
    if (_setmode(_fileno(stdin), _O_BINARY) == -1 ||
        _setmode(_fileno(stdout), _O_BINARY) == -1) {
      throw std::runtime_error("The decoder could not enable binary input and output.");
    }
#endif
    const std::vector<unsigned char> input = read_input();
    const quickpreset::raw::DecodedImage image = quickpreset::raw::decode(input);
    std::fprintf(stdout, "P6\n%zu %zu\n255\n", image.width, image.height);
    if (std::fwrite(image.pixels.data(), 1, image.pixels.size(), stdout) != image.pixels.size() ||
        std::fflush(stdout) != 0) {
      throw std::runtime_error("The decoded image could not be written.");
    }
    std::fprintf(stderr, "%s\n", image.metadata_json().c_str());
    return 0;
  } catch (const std::exception &error) {
    std::fprintf(stderr, "QuickPreset RAW decoder: %s\n", error.what());
    return 1;
  } catch (...) {
    std::fprintf(stderr, "QuickPreset RAW decoder: an unknown decoding error occurred.\n");
    return 1;
  }
}
