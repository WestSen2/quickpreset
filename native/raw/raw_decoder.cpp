#include "raw_decoder.h"

#include <memory>
#include <stdexcept>

#include "libraw/libraw.h"

namespace quickpreset::raw {
namespace {
void check_libraw(int result, const char *operation) {
  if (result != LIBRAW_SUCCESS) {
    throw std::runtime_error(std::string(operation) + ": " + libraw_strerror(result));
  }
}
}  // namespace

std::string json_escape(const std::string &value) {
  std::string escaped;
  for (const unsigned char character : value) {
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

std::string DecodedImage::metadata_json() const {
  return "{\"decoder\":\"" + json_escape(decoder) + "\",\"make\":\"" +
         json_escape(make) + "\",\"model\":\"" + json_escape(model) +
         "\",\"width\":" + std::to_string(width) + ",\"height\":" +
         std::to_string(height) + ",\"orientation\":" + std::to_string(orientation) + "}";
}

DecodedImage decode(const std::vector<unsigned char> &input) {
  if (input.empty()) throw std::runtime_error("The RAW file is empty.");
  if (input.size() > kMaxInputBytes) {
    throw std::runtime_error("The RAW file exceeds the 150 MB input limit.");
  }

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
  if (expected_size != image->data_size || expected_size > kMaxDecodedBytes) {
    throw std::runtime_error("LibRaw returned an inconsistent decoded image size.");
  }

  DecodedImage decoded;
  decoded.width = width;
  decoded.height = height;
  decoded.orientation = raw.imgdata.sizes.flip;
  decoded.decoder = std::string("LibRaw ") + LibRaw::version();
  decoded.make = raw.imgdata.idata.make;
  decoded.model = raw.imgdata.idata.model;
  decoded.pixels.assign(image->data, image->data + image->data_size);
  return decoded;
}

}  // namespace quickpreset::raw
