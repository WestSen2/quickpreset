#include "loopback_server.h"

#include <windows.h>
#include <commdlg.h>
#include <shellapi.h>
#include <shlobj.h>
#include <cwchar>

#include <array>
#include <cstdint>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

#include "loopback_server.h"
#include "webview.h"

namespace {
namespace fs = std::filesystem;

std::wstring widen(const std::string &value) {
  if (value.empty()) return {};
  const int size = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, value.data(),
                                      static_cast<int>(value.size()), nullptr, 0);
  if (size <= 0) throw std::runtime_error("The text is not valid UTF-8.");
  std::wstring output(static_cast<std::size_t>(size), L'\0');
  MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, value.data(),
                      static_cast<int>(value.size()), output.data(), size);
  return output;
}

void append_utf8(std::string &output, std::uint32_t point) {
  if (point <= 0x7f) output += static_cast<char>(point);
  else if (point <= 0x7ff) {
    output += static_cast<char>(0xc0 | (point >> 6));
    output += static_cast<char>(0x80 | (point & 0x3f));
  } else if (point <= 0xffff) {
    output += static_cast<char>(0xe0 | (point >> 12));
    output += static_cast<char>(0x80 | ((point >> 6) & 0x3f));
    output += static_cast<char>(0x80 | (point & 0x3f));
  } else {
    output += static_cast<char>(0xf0 | (point >> 18));
    output += static_cast<char>(0x80 | ((point >> 12) & 0x3f));
    output += static_cast<char>(0x80 | ((point >> 6) & 0x3f));
    output += static_cast<char>(0x80 | (point & 0x3f));
  }
}

int hex(char value) {
  if (value >= '0' && value <= '9') return value - '0';
  if (value >= 'a' && value <= 'f') return value - 'a' + 10;
  if (value >= 'A' && value <= 'F') return value - 'A' + 10;
  return -1;
}

std::vector<std::string> parse_string_array(const std::string &json) {
  std::vector<std::string> values;
  std::size_t position = json.find('[');
  if (position == std::string::npos) throw std::runtime_error("The native request is invalid.");
  ++position;
  while (position < json.size()) {
    while (position < json.size() && (json[position] == ' ' || json[position] == ',' || json[position] == '\n' || json[position] == '\r' || json[position] == '\t')) ++position;
    if (position < json.size() && json[position] == ']') return values;
    if (position >= json.size() || json[position++] != '"') throw std::runtime_error("The native request is invalid.");
    std::string value;
    bool closed = false;
    while (position < json.size()) {
      const char character = json[position++];
      if (character == '"') { closed = true; break; }
      if (character != '\\') {
        if (static_cast<unsigned char>(character) < 0x20) throw std::runtime_error("The native request contains invalid text.");
        value += character;
        continue;
      }
      if (position >= json.size()) throw std::runtime_error("The native request ends unexpectedly.");
      const char escaped = json[position++];
      switch (escaped) {
        case '"': value += '"'; break;
        case '\\': value += '\\'; break;
        case '/': value += '/'; break;
        case 'b': value += '\b'; break;
        case 'f': value += '\f'; break;
        case 'n': value += '\n'; break;
        case 'r': value += '\r'; break;
        case 't': value += '\t'; break;
        case 'u': {
          if (position + 4 > json.size()) throw std::runtime_error("The native request contains invalid Unicode.");
          std::uint32_t point = 0;
          for (int i = 0; i < 4; ++i) {
            const int digit = hex(json[position++]);
            if (digit < 0) throw std::runtime_error("The native request contains invalid Unicode.");
            point = point * 16 + static_cast<std::uint32_t>(digit);
          }
          if (point >= 0xd800 && point <= 0xdbff) {
            if (position + 6 > json.size() || json[position] != '\\' || json[position + 1] != 'u') {
              throw std::runtime_error("The native request contains an incomplete Unicode pair.");
            }
            position += 2;
            std::uint32_t low = 0;
            for (int i = 0; i < 4; ++i) {
              const int digit = hex(json[position++]);
              if (digit < 0) throw std::runtime_error("The native request contains invalid Unicode.");
              low = low * 16 + static_cast<std::uint32_t>(digit);
            }
            if (low < 0xdc00 || low > 0xdfff) throw std::runtime_error("The native request contains invalid Unicode.");
            point = 0x10000 + ((point - 0xd800) << 10) + (low - 0xdc00);
          }
          append_utf8(value, point);
          break;
        }
        default: throw std::runtime_error("The native request contains an invalid escape.");
      }
    }
    if (!closed) throw std::runtime_error("The native request ends unexpectedly.");
    values.push_back(std::move(value));
  }
  throw std::runtime_error("The native request is incomplete.");
}

std::vector<unsigned char> decode_base64(const std::string &encoded) {
  std::array<int, 256> table{};
  table.fill(-1);
  const std::string alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  for (std::size_t i = 0; i < alphabet.size(); ++i) table[static_cast<unsigned char>(alphabet[i])] = static_cast<int>(i);
  if (encoded.empty() || encoded.size() % 4 != 0) throw std::runtime_error("The export data is not valid Base64.");
  std::vector<unsigned char> output;
  output.reserve(encoded.size() / 4 * 3);
  for (std::size_t i = 0; i < encoded.size(); i += 4) {
    const bool last = i + 4 == encoded.size();
    const int a = table[static_cast<unsigned char>(encoded[i])];
    const int b = table[static_cast<unsigned char>(encoded[i + 1])];
    const int c = encoded[i + 2] == '=' && last ? 0 : table[static_cast<unsigned char>(encoded[i + 2])];
    const int d = encoded[i + 3] == '=' && last ? 0 : table[static_cast<unsigned char>(encoded[i + 3])];
    if (a < 0 || b < 0 || c < 0 || d < 0 || (!last && (encoded[i + 2] == '=' || encoded[i + 3] == '='))) {
      throw std::runtime_error("The export data is not valid Base64.");
    }
    const std::uint32_t value = static_cast<std::uint32_t>(a << 18 | b << 12 | c << 6 | d);
    output.push_back(static_cast<unsigned char>(value >> 16));
    if (encoded[i + 2] != '=') output.push_back(static_cast<unsigned char>(value >> 8));
    if (encoded[i + 3] != '=') output.push_back(static_cast<unsigned char>(value));
  }
  return output;
}

void write_atomic(const fs::path &destination, const std::vector<unsigned char> &data) {
  fs::create_directories(destination.parent_path());
  fs::path temporary = destination;
  temporary += L".tmp";
  {
    std::ofstream output(temporary, std::ios::binary | std::ios::trunc);
    if (!output) throw std::runtime_error("The destination file could not be created.");
    if (!data.empty()) output.write(reinterpret_cast<const char *>(data.data()), static_cast<std::streamsize>(data.size()));
    output.flush();
    if (!output) {
      output.close();
      fs::remove(temporary);
      throw std::runtime_error("The complete file could not be written.");
    }
  }
  if (!MoveFileExW(temporary.c_str(), destination.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
    fs::remove(temporary);
    throw std::runtime_error("The destination file could not be replaced.");
  }
}

fs::path app_directory() {
  wchar_t path[MAX_PATH]{};
  if (FAILED(SHGetFolderPathW(nullptr, CSIDL_LOCAL_APPDATA, nullptr, 0, path))) {
    throw std::runtime_error("The Windows application-data folder could not be found.");
  }
  return fs::path(path) / L"QuickPreset";
}

fs::path executable_directory() {
  std::vector<wchar_t> buffer(32768, L'\0');
  const DWORD length = GetModuleFileNameW(nullptr, buffer.data(), static_cast<DWORD>(buffer.size()));
  if (length == 0 || length >= buffer.size()) throw std::runtime_error("The application location could not be found.");
  return fs::path(std::wstring(buffer.data(), length)).parent_path();
}

std::string read_presets(const fs::path &path) {
  std::ifstream input(path, std::ios::binary | std::ios::ate);
  if (!input) return "[]";
  const auto end = input.tellg();
  if (end < 0 || end > 25 * 1024 * 1024) return "[]";
  std::string data(static_cast<std::size_t>(end), '\0');
  input.seekg(0);
  if (!data.empty()) input.read(data.data(), end);
  if (!input && !data.empty()) return "[]";
  return data.empty() ? "[]" : data;
}

std::string save_export(const std::string &request) {
  const auto arguments = parse_string_array(request);
  if (arguments.size() != 3) return "{\"ok\":false,\"error\":\"The save request is invalid.\"}";
  const std::string &id = arguments[0];
  try {
    const std::wstring filename = widen(arguments[1]);
    if (filename.empty() || filename.find_first_of(L"/\\") != std::wstring::npos) {
      throw std::runtime_error("The suggested filename is invalid.");
    }
    const auto bytes = decode_base64(arguments[2]);
    if (bytes.empty() || bytes.size() > 512ULL * 1024ULL * 1024ULL) {
      throw std::runtime_error("The export is empty or exceeds the 512 MB save limit.");
    }
    std::array<wchar_t, 32768> destination{};
    wcsncpy(destination.data(), filename.c_str(), destination.size() - 1);
    OPENFILENAMEW dialog{};
    dialog.lStructSize = sizeof(dialog);
    dialog.hwndOwner = GetActiveWindow();
    dialog.lpstrFile = destination.data();
    dialog.nMaxFile = static_cast<DWORD>(destination.size());
    dialog.lpstrFilter = L"JPEG image (*.jpg)\0*.jpg\0ZIP archive (*.zip)\0*.zip\0All files (*.*)\0*.*\0\0";
    dialog.nFilterIndex = filename.size() >= 4 && filename.substr(filename.size() - 4) == L".zip" ? 2 : 1;
    dialog.lpstrDefExt = dialog.nFilterIndex == 2 ? L"zip" : L"jpg";
    dialog.Flags = OFN_OVERWRITEPROMPT | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR;
    if (!GetSaveFileNameW(&dialog)) {
      const DWORD error = CommDlgExtendedError();
      return "{\"id\":" + webview::json_escape(id) + ",\"ok\":false,\"error\":" +
             webview::json_escape(error == 0 ? "Save cancelled" : "The Windows save dialog could not be opened.") + "}";
    }
    write_atomic(destination.data(), bytes);
    return "{\"id\":" + webview::json_escape(id) + ",\"ok\":true,\"error\":null}";
  } catch (const std::exception &error) {
    return "{\"id\":" + webview::json_escape(id) + ",\"ok\":false,\"error\":" +
           webview::json_escape(error.what()) + "}";
  }
}

std::string save_presets(const std::string &request, const fs::path &path) {
  try {
    const auto arguments = parse_string_array(request);
    if (arguments.size() != 1 || arguments[0].size() > 25ULL * 1024ULL * 1024ULL) {
      throw std::runtime_error("The personal-preset data is invalid or too large.");
    }
    const std::string &json = arguments[0];
    const auto first = json.find_first_not_of(" \t\r\n");
    const auto last = json.find_last_not_of(" \t\r\n");
    if (first == std::string::npos || json[first] != '[' || json[last] != ']') {
      throw std::runtime_error("Personal presets must be stored as a JSON array.");
    }
    write_atomic(path, std::vector<unsigned char>(json.begin(), json.end()));
    return "{\"ok\":true}";
  } catch (const std::exception &error) {
    return "{\"ok\":false,\"error\":" + webview::json_escape(error.what()) + "}";
  }
}

void show_runtime_error(const std::string &message) {
  const std::wstring text = widen(message +
      "\n\nQuickPreset needs Microsoft WebView2 Runtime. Would you like to open Microsoft's installer page?");
  if (MessageBoxW(nullptr, text.c_str(), L"QuickPreset could not open",
                  MB_ICONERROR | MB_YESNO | MB_DEFBUTTON2) == IDYES) {
    ShellExecuteW(nullptr, L"open", L"https://go.microsoft.com/fwlink/p/?LinkId=2124703",
                  nullptr, nullptr, SW_SHOWNORMAL);
  }
}
}  // namespace

int WINAPI WinMain(HINSTANCE, HINSTANCE, LPSTR, int) {
  bool serve_only = false;
  for (int index = 1; index < __argc; ++index) {
    if (std::string(__argv[index]) == "--serve-only") serve_only = true;
  }
  try {
    quickpreset::windows::LoopbackServer server(executable_directory() / L"web");
    server.start();
    if (serve_only) {
      std::cout << server.url() << std::endl;
      while (true) Sleep(1000);
    }

    webview::webview window(false, nullptr);
    window.set_title("QuickPreset");
    window.set_size(1440, 900, WEBVIEW_HINT_NONE);
    window.set_size(960, 640, WEBVIEW_HINT_MIN);
    const fs::path data_directory = app_directory();
    fs::create_directories(data_directory);
    const fs::path preset_path = data_directory / L"personal-presets.json";
    const std::string stored = read_presets(preset_path);
    window.init("window.quickPresetPlatform='windows';window.quickPresetNativePresets=[];try{const value=JSON.parse(" +
                webview::json_escape(stored) + ");if(Array.isArray(value))window.quickPresetNativePresets=value;}catch(e){}");
    window.bind("quickPresetSave", [](const std::string &request) { return save_export(request); });
    window.bind("quickPresetStorage", [preset_path](const std::string &request) { return save_presets(request, preset_path); });
    window.navigate(server.url());
    window.run();
    server.stop();
    return 0;
  } catch (const webview::exception &error) {
    show_runtime_error(error.what());
  } catch (const std::exception &error) {
    show_runtime_error(error.what());
  } catch (...) {
    show_runtime_error("An unknown application error occurred.");
  }
  return 1;
}
