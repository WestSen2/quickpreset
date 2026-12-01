#pragma once

#include <winsock2.h>

#include <atomic>
#include <filesystem>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

namespace quickpreset::windows {

class LoopbackServer {
public:
  explicit LoopbackServer(std::filesystem::path web_root);
  ~LoopbackServer();
  LoopbackServer(const LoopbackServer &) = delete;
  LoopbackServer &operator=(const LoopbackServer &) = delete;

  void start();
  void stop();
  unsigned short port() const { return port_; }
  std::string url() const;

private:
  void accept_loop();
  void handle_client(SOCKET client);

  std::filesystem::path web_root_;
  SOCKET listener_ = INVALID_SOCKET;
  unsigned short port_ = 0;
  std::atomic<bool> stopping_{false};
  std::thread accept_thread_;
  std::mutex workers_mutex_;
  std::vector<std::thread> workers_;
};

}  // namespace quickpreset::windows
