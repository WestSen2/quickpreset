#include <fstream>
#include <iostream>
#include <stdexcept>

#include "png_encoder.h"

int main(int argc, char **argv) {
  if (argc != 2) return 2;
  try {
    quickpreset::raw::DecodedImage image;
    image.width = 2;
    image.height = 2;
    image.pixels = {255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255};
    const auto png = quickpreset::raw::encode_png(image);
    if (png.size() < 50) throw std::runtime_error("PNG output is unexpectedly small.");
    std::ofstream output(argv[1], std::ios::binary);
    output.write(reinterpret_cast<const char *>(png.data()), static_cast<std::streamsize>(png.size()));
    if (!output) throw std::runtime_error("The test PNG could not be written.");
    image.height = 3;
    bool rejected = false;
    try { quickpreset::raw::encode_png(image); } catch (const std::invalid_argument &) { rejected = true; }
      catch (const std::runtime_error &) { rejected = true; }
    if (!rejected) throw std::runtime_error("Inconsistent image dimensions were accepted.");
    std::cout << "PNG encoder created a valid-sized RGB image and rejected inconsistent dimensions.\n";
    return 0;
  } catch (const std::exception &error) {
    std::cerr << error.what() << '\n';
    return 1;
  }
}
