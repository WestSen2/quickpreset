#pragma once

#include <vector>

#include "raw_decoder.h"

namespace quickpreset::raw {
std::vector<unsigned char> encode_png(const DecodedImage &image);
}  // namespace quickpreset::raw
