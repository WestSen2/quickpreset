#include "loopback_server.h"

#include <algorithm>
#include <array>
#include <chrono>
#include <condition_variable>
#include <cctype>
#include <cstdint>
#include <fstream>
#include <future>
#include <map>
#include <sstream>
#include <stdexcept>

#include "png_encoder.h"
#include "raw_decoder.h"

namespace quickpreset::windows {
namespace {
using raw::kMaxInputBytes;
constexpr std::size_t kMaxHeaderBytes = 16 * 1024;
constexpr std::size_t kMaxPngBytes = raw::kMaxDecodedBytes + 16ULL * 1024ULL * 1024ULL;

struct SocketGuard {
  SOCKET socket;
  explicit SocketGuard(SOCKET value) : socket(value) {}
  ~SocketGuard() { if (socket != INVALID_SOCKET) closesocket(socket); }
};

struct WsaGuard {
  WsaGuard() {
    WSADATA data{};
    if (WSAStartup(MAKEWORD(2, 2), &data) != 0) {
      throw std::runtime_error("Windows networking could not be initialized.");
    }
  }
  ~WsaGuard() { WSACleanup(); }
};

std::string lower(std::string value) {
  std::transform(value.begin(), value.end(), value.begin(),
                 [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
  return value;
}

std::string trim(const std::string &value) {
  const auto first = value.find_first_not_of(" \t");
  if (first == std::string::npos) return "";
  return value.substr(first, value.find_last_not_of(" \t") - first + 1);
}

bool send_all(SOCKET socket, const unsigned char *data, std::size_t size) {
  while (size > 0) {
    const int chunk = static_cast<int>(std::min<std::size_t>(size, 1024 * 1024));
    const int sent = send(socket, reinterpret_cast<const char *>(data), chunk, 0);
    if (sent <= 0) return false;
    data += sent;
    size -= static_cast<std::size_t>(sent);
  }
  return true;
}

void respond(SOCKET socket, int status, const std::string &reason,
             const std::vector<unsigned char> &body, const std::string &content_type,
             const std::map<std::string, std::string> &extra = {}) {
  std::ostringstream headers;
  headers << "HTTP/1.1 " << status << ' ' << reason << "\r\n"
          << "Content-Type: " << content_type << "\r\n"
          << "Content-Length: " << body.size() << "\r\n"
          << "Cache-Control: no-store\r\n"
          << "X-Content-Type-Options: nosniff\r\n"
          << "Connection: close\r\n";
  for (const auto &[name, value] : extra) headers << name << ": " << value << "\r\n";
  headers << "\r\n";
  const std::string text = headers.str();
  if (send_all(socket, reinterpret_cast<const unsigned char *>(text.data()), text.size()) && !body.empty()) {
    send_all(socket, body.data(), body.size());
  }
}

void respond_text(SOCKET socket, int status, const std::string &reason, const std::string &message) {
  const std::string bounded = message.empty() ? reason : message.substr(message.size() > 1200 ? message.size() - 1200 : 0);
  respond(socket, status, reason, std::vector<unsigned char>(bounded.begin(), bounded.end()),
          "text/plain; charset=utf-8");
}

std::string base64_encode(const std::string &input) {
  constexpr char alphabet[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  std::string output;
  output.reserve((input.size() + 2) / 3 * 4);
  for (std::size_t i = 0; i < input.size(); i += 3) {
    const std::uint32_t value = static_cast<unsigned char>(input[i]) << 16 |
        (i + 1 < input.size() ? static_cast<unsigned char>(input[i + 1]) << 8 : 0) |
        (i + 2 < input.size() ? static_cast<unsigned char>(input[i + 2]) : 0);
    output += alphabet[(value >> 18) & 63];
    output += alphabet[(value >> 12) & 63];
    output += i + 1 < input.size() ? alphabet[(value >> 6) & 63] : '=';
    output += i + 2 < input.size() ? alphabet[value & 63] : '=';
  }
  return output;
}

int hex_value(char value) {
  if (value >= '0' && value <= '9') return value - '0';
  if (value >= 'a' && value <= 'f') return value - 'a' + 10;
  if (value >= 'A' && value <= 'F') return value - 'A' + 10;
  return -1;
}

std::string percent_decode(const std::string &value) {
  std::string decoded;
  for (std::size_t i = 0; i < value.size(); ++i) {
    if (value[i] == '%') {
      if (i + 2 >= value.size()) throw std::runtime_error("Invalid URL encoding.");
      const int high = hex_value(value[i + 1]);
      const int low = hex_value(value[i + 2]);
      if (high < 0 || low < 0) throw std::runtime_error("Invalid URL encoding.");
      decoded += static_cast<char>((high << 4) | low);
      i += 2;
    } else {
      decoded += value[i];
    }
  }
  return decoded;
}

std::string content_type(const std::filesystem::path &path) {
  const std::string extension = lower(path.extension().string());
  if (extension == ".html") return "text/html; charset=utf-8";
  if (extension == ".js") return "text/javascript; charset=utf-8";
  if (extension == ".css") return "text/css; charset=utf-8";
  if (extension == ".json" || extension == ".map") return "application/json; charset=utf-8";
  if (extension == ".svg") return "image/svg+xml";
  if (extension == ".png") return "image/png";
  if (extension == ".jpg" || extension == ".jpeg") return "image/jpeg";
  if (extension == ".webp") return "image/webp";
  if (extension == ".woff") return "font/woff";
  if (extension == ".woff2") return "font/woff2";
  if (extension == ".ico") return "image/x-icon";
  return "application/octet-stream";
}

struct DecodeState {
  std::mutex mutex;
  std::condition_variable ready;
  bool complete = false;
  std::vector<unsigned char> png;
  std::string metadata;
  std::string error;
};

void decode_async(const std::vector<unsigned char> &payload,
                  std::vector<unsigned char> &png, std::string &metadata) {
  auto state = std::make_shared<DecodeState>();
  std::thread([state, payload]() mutable {
    try {
      const auto image = raw::decode(payload);
      auto encoded = raw::encode_png(image);
      const auto decoded_metadata = image.metadata_json();
      std::lock_guard<std::mutex> lock(state->mutex);
      state->png = std::move(encoded);
      state->metadata = std::move(decoded_metadata);
    } catch (const std::exception &error) {
      std::lock_guard<std::mutex> lock(state->mutex);
      state->error = error.what();
    } catch (...) {
      std::lock_guard<std::mutex> lock(state->mutex);
      state->error = "An unknown RAW decoding error occurred.";
    }
    std::lock_guard<std::mutex> lock(state->mutex);
    state->complete = true;
    state->ready.notify_all();
  }).detach();

  std::unique_lock<std::mutex> lock(state->mutex);
  if (!state->ready.wait_for(lock, std::chrono::seconds(120),
                             [&] { return state->complete; })) {
    throw std::runtime_error("RAW decoding took over 120 seconds. Try a smaller file.");
  }
  if (!state->error.empty()) throw std::runtime_error(state->error);
  png = std::move(state->png);
  metadata = std::move(state->metadata);
}
}  // namespace

LoopbackServer::LoopbackServer(std::filesystem::path web_root)
    : web_root_(std::move(web_root)) {
  static WsaGuard wsa;
  if (!std::filesystem::is_directory(web_root_)) {
    throw std::runtime_error("The bundled web application is missing.");
  }
  listener_ = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
  if (listener_ == INVALID_SOCKET) throw std::runtime_error("The local server socket could not be created.");
  sockaddr_in address{};
  address.sin_family = AF_INET;
  address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  address.sin_port = 0;
  if (bind(listener_, reinterpret_cast<sockaddr *>(&address), sizeof(address)) == SOCKET_ERROR ||
      listen(listener_, 16) == SOCKET_ERROR) {
    closesocket(listener_);
    listener_ = INVALID_SOCKET;
    throw std::runtime_error("The loopback-only local server could not start.");
  }
  int length = sizeof(address);
  if (getsockname(listener_, reinterpret_cast<sockaddr *>(&address), &length) == SOCKET_ERROR) {
    throw std::runtime_error("The local server port could not be determined.");
  }
  port_ = ntohs(address.sin_port);
}

LoopbackServer::~LoopbackServer() { stop(); }

void LoopbackServer::start() {
  accept_thread_ = std::thread(&LoopbackServer::accept_loop, this);
}

void LoopbackServer::stop() {
  stopping_ = true;
  if (listener_ != INVALID_SOCKET) {
    closesocket(listener_);
    listener_ = INVALID_SOCKET;
  }
  if (accept_thread_.joinable()) accept_thread_.join();
  std::lock_guard<std::mutex> lock(workers_mutex_);
  for (auto &worker : workers_) if (worker.joinable()) worker.join();
  workers_.clear();
}

std::string LoopbackServer::url() const {
  return "http://127.0.0.1:" + std::to_string(port_) + "/";
}

void LoopbackServer::accept_loop() {
  while (!stopping_) {
    sockaddr_in client_address{};
    int length = sizeof(client_address);
    const SOCKET client = accept(listener_, reinterpret_cast<sockaddr *>(&client_address), &length);
    if (client == INVALID_SOCKET) break;
    if (client_address.sin_addr.s_addr != htonl(INADDR_LOOPBACK)) {
      closesocket(client);
      continue;
    }
    const DWORD timeout = 30000;
    setsockopt(client, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char *>(&timeout), sizeof(timeout));
    setsockopt(client, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char *>(&timeout), sizeof(timeout));
    std::lock_guard<std::mutex> lock(workers_mutex_);
    workers_.emplace_back(&LoopbackServer::handle_client, this, client);
  }
}

void LoopbackServer::handle_client(SOCKET client) {
  SocketGuard guard(client);
  try {
    std::string received;
    std::array<char, 4096> chunk{};
    while (received.find("\r\n\r\n") == std::string::npos) {
      const int count = recv(client, chunk.data(), static_cast<int>(chunk.size()), 0);
      if (count <= 0) return;
      received.append(chunk.data(), static_cast<std::size_t>(count));
      if (received.size() > kMaxHeaderBytes && received.find("\r\n\r\n") == std::string::npos) {
        respond_text(client, 431, "Headers Too Large", "The local request headers are too large.");
        return;
      }
    }
    const std::size_t header_end = received.find("\r\n\r\n");
    const std::string header_text = received.substr(0, header_end);
    std::istringstream lines(header_text);
    std::string request_line;
    std::getline(lines, request_line);
    if (!request_line.empty() && request_line.back() == '\r') request_line.pop_back();
    std::istringstream request(request_line);
    std::string method;
    std::string target;
    std::string version;
    request >> method >> target >> version;
    if (method.empty() || target.empty() || version != "HTTP/1.1") {
      respond_text(client, 400, "Bad Request", "The local request is invalid.");
      return;
    }

    std::map<std::string, std::string> headers;
    std::string line;
    while (std::getline(lines, line)) {
      if (!line.empty() && line.back() == '\r') line.pop_back();
      const auto colon = line.find(':');
      if (colon == std::string::npos) continue;
      headers[lower(trim(line.substr(0, colon)))] = trim(line.substr(colon + 1));
    }
    const std::string expected_origin = "http://127.0.0.1:" + std::to_string(port_);
    const auto origin = headers.find("origin");
    if (origin != headers.end() && origin->second != expected_origin) {
      respond_text(client, 403, "Forbidden", "The request came from an untrusted origin.");
      return;
    }
    const std::string path = target.substr(0, target.find('?'));

    if (method == "GET" && path == "/api/raw-status") {
      const std::string body = "{\"available\":true,\"decoder\":\"LibRaw 0.22.3\",\"message\":null}";
      respond(client, 200, "OK", std::vector<unsigned char>(body.begin(), body.end()), "application/json");
      return;
    }
    if (method == "POST") {
      if (path != "/api/decode-raw") {
        respond_text(client, 404, "Not Found", "This local API endpoint does not exist.");
        return;
      }
      const auto content_length = headers.find("content-length");
      if (content_length == headers.end()) {
        respond_text(client, 411, "Length Required", "The RAW request needs a valid content length.");
        return;
      }
      std::size_t length = 0;
      try {
        length = static_cast<std::size_t>(std::stoull(content_length->second));
      } catch (...) {
        respond_text(client, 400, "Bad Request", "The RAW content length is invalid.");
        return;
      }
      if (length == 0) {
        respond_text(client, 400, "Bad Request", "The RAW request is empty.");
        return;
      }
      if (length > kMaxInputBytes) {
        respond_text(client, 413, "Payload Too Large", "This RAW file is over 150 MB. Choose a smaller file.");
        return;
      }
      std::vector<unsigned char> payload;
      const std::string initial = received.substr(header_end + 4);
      payload.insert(payload.end(), initial.begin(), initial.end());
      while (payload.size() < length) {
        const int wanted = static_cast<int>(std::min<std::size_t>(chunk.size(), length - payload.size()));
        const int count = recv(client, chunk.data(), wanted, 0);
        if (count <= 0) {
          respond_text(client, 400, "Bad Request", "The RAW upload ended before the complete file arrived.");
          return;
        }
        payload.insert(payload.end(), chunk.data(), chunk.data() + count);
      }
      if (payload.size() != length) {
        respond_text(client, 400, "Bad Request", "The RAW request contains unexpected trailing data.");
        return;
      }
      try {
        std::vector<unsigned char> png;
        std::string metadata;
        decode_async(payload, png, metadata);
        if (png.empty() || png.size() > kMaxPngBytes) {
          respond_text(client, 502, "Bad Gateway", "The decoded PNG is empty or too large.");
          return;
        }
        respond(client, 200, "OK", png, "image/png",
                {{"X-QuickPreset-Raw-Metadata", base64_encode(metadata)}});
      } catch (const std::exception &error) {
        const std::string message = error.what();
        const bool timeout = message.find("120 seconds") != std::string::npos;
        respond_text(client, timeout ? 504 : 422, timeout ? "Gateway Timeout" : "Unprocessable Entity", message);
      }
      return;
    }
    if (method != "GET" && method != "HEAD") {
      respond_text(client, 405, "Method Not Allowed", "This local request method is not supported.");
      return;
    }

    const std::string decoded_path = percent_decode(path);
    if (decoded_path.find('\\') != std::string::npos || decoded_path.find('\0') != std::string::npos) {
      respond_text(client, 403, "Forbidden", "The requested asset path is not allowed.");
      return;
    }
    std::filesystem::path relative = decoded_path == "/" ? "index.html" : decoded_path.substr(1);
    if (relative.is_absolute() || relative.has_root_name() || relative.has_root_directory() ||
        decoded_path.find(':') != std::string::npos) {
      respond_text(client, 403, "Forbidden", "The requested asset path is not allowed.");
      return;
    }
    for (const auto &part : relative) {
      if (part == ".." || part == "." || part.empty()) {
        respond_text(client, 403, "Forbidden", "The requested asset path is not allowed.");
        return;
      }
    }
    const std::filesystem::path file = web_root_ / relative;
    std::ifstream input(file, std::ios::binary | std::ios::ate);
    if (!input || !std::filesystem::is_regular_file(file)) {
      respond_text(client, 404, "Not Found", "The bundled asset does not exist.");
      return;
    }
    const auto end = input.tellg();
    if (end < 0 || static_cast<std::uint64_t>(end) > 64ULL * 1024ULL * 1024ULL) {
      respond_text(client, 413, "Payload Too Large", "The bundled asset is too large.");
      return;
    }
    std::vector<unsigned char> body(static_cast<std::size_t>(end));
    input.seekg(0);
    if (!body.empty()) input.read(reinterpret_cast<char *>(body.data()), end);
    if (!input && !body.empty()) {
      respond_text(client, 500, "Internal Server Error", "The bundled asset could not be read.");
      return;
    }
    respond(client, 200, "OK", method == "HEAD" ? std::vector<unsigned char>{} : body, content_type(file));
  } catch (const std::exception &error) {
    respond_text(client, 400, "Bad Request", error.what());
  } catch (...) {
    respond_text(client, 500, "Internal Server Error", "The local server encountered an unknown error.");
  }
}

}  // namespace quickpreset::windows
