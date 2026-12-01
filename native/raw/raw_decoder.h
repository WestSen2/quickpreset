#pragma once

#include <cstddef>
#include <string>
#include <vector>

namespace quickpreset::raw {

constexpr std::size_t kMaxInputBytes = 150ULL * 1024ULL * 1024ULL;
constexpr std::size_t kMaxOutputPixels = 120ULL * 1000ULL * 1000ULL;
constexpr std::size_t kMaxDecodedBytes = kMaxOutputPixels * 3ULL;

struct DecodedImage {
  std::size_t width = 0;
  std::size_t height = 0;
  int orientation = 0;
  std::string decoder;
  std::string make;
  std::string model;
  std::vector<unsigned char> pixels;

  std::string metadata_json() const;
};

std::string json_escape(const std::string &value);
DecodedImage decode(const std::vector<unsigned char> &input);

}  // namespace quickpreset::raw
