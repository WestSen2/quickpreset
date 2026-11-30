import Cocoa
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKUIDelegate {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var serverProcess: Process?
    private var serverOutput = ""
    private let storageQueue = DispatchQueue(label: "com.westsen2.quickpreset.storage")

    private var presetStorageURL: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("QuickPreset", isDirectory: true)
            .appendingPathComponent("personal-presets.json")
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let configuration = WKWebViewConfiguration()
        configuration.userContentController.add(self, name: "quickPresetSave")
        configuration.userContentController.add(self, name: "quickPresetStorage")
        configuration.preferences.setValue(true, forKey: "developerExtrasEnabled")

        let storedPresets = readStoredPresets()
        let presetScript = WKUserScript(
            source: "window.quickPresetNativePresets = \(storedPresets);",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        configuration.userContentController.addUserScript(presetScript)

        webView = WKWebView(frame: .zero, configuration: configuration)
        webView.uiDelegate = self
        webView.allowsMagnification = true

        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1440, height: 900),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "QuickPreset"
        window.minSize = NSSize(width: 960, height: 640)
        window.contentView = webView
        window.center()
        window.makeKeyAndOrderFront(nil)

        NSApp.setActivationPolicy(.regular)
        NSApp.activate(ignoringOtherApps: true)
        startBundledServer()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func applicationWillTerminate(_ notification: Notification) {
        serverProcess?.terminate()
        storageQueue.sync {}
    }

    private func readStoredPresets() -> String {
        guard let data = try? Data(contentsOf: presetStorageURL),
              let value = try? JSONSerialization.jsonObject(with: data),
              value is [Any],
              let validated = try? JSONSerialization.data(withJSONObject: value),
              let json = String(data: validated, encoding: .utf8) else {
            return "[]"
        }
        return json
    }

    private func writeStoredPresets(_ presets: [Any]) {
        guard JSONSerialization.isValidJSONObject(presets),
              let data = try? JSONSerialization.data(withJSONObject: presets, options: [.prettyPrinted, .sortedKeys]) else {
            return
        }

        let destination = presetStorageURL
        storageQueue.async {
            do {
                try FileManager.default.createDirectory(
                    at: destination.deletingLastPathComponent(),
                    withIntermediateDirectories: true
                )
                try data.write(to: destination, options: .atomic)
            } catch {
                DispatchQueue.main.async { [weak self] in
                    self?.showFatalError("Personal presets could not be saved: \(error.localizedDescription)")
                }
            }
        }
    }

    private func startBundledServer() {
        guard let launcher = Bundle.main.resourceURL?.appendingPathComponent("macos_preview_launcher.py") else {
            showFatalError("The bundled application server is missing.")
            return
        }

        let process = Process()
        let output = Pipe()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/python3")
        process.arguments = [launcher.path, "--serve-only", "--print-url"]
        process.standardOutput = output
        process.standardError = output
        serverProcess = process

        output.fileHandleForReading.readabilityHandler = { [weak self] handle in
            guard let self else { return }
            let data = handle.availableData
            guard !data.isEmpty, let text = String(data: data, encoding: .utf8) else { return }
            self.serverOutput += text

            while let newline = self.serverOutput.firstIndex(of: "\n") {
                let line = String(self.serverOutput[..<newline]).trimmingCharacters(in: .whitespacesAndNewlines)
                self.serverOutput.removeSubrange(...newline)
                if line.hasPrefix("http://127.0.0.1:"), let url = URL(string: line) {
                    output.fileHandleForReading.readabilityHandler = nil
                    DispatchQueue.main.async {
                        self.webView.load(URLRequest(url: url))
                    }
                } else if !line.isEmpty && !line.hasPrefix("QuickPreset") {
                    DispatchQueue.main.async {
                        self.showFatalError(line)
                    }
                }
            }
        }

        do {
            try process.run()
        } catch {
            showFatalError("QuickPreset could not start its local image workspace: \(error.localizedDescription)")
        }
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.canChooseFiles = true
        panel.begin { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "quickPresetStorage" {
            guard let body = message.body as? [String: Any],
                  let presets = body["presets"] as? [Any] else {
                return
            }
            writeStoredPresets(presets)
            return
        }

        guard message.name == "quickPresetSave",
              let body = message.body as? [String: Any],
              let id = body["id"] as? String,
              let filename = body["filename"] as? String,
              let encoded = body["data"] as? String,
              let data = Data(base64Encoded: encoded) else {
            return
        }

        DispatchQueue.main.async {
            let panel = NSSavePanel()
            panel.nameFieldStringValue = filename
            panel.canCreateDirectories = true
            panel.begin { [weak self] response in
                var errorMessage: String? = nil
                var succeeded = false
                if response == .OK, let destination = panel.url {
                    do {
                        try data.write(to: destination, options: .atomic)
                        succeeded = true
                    } catch {
                        errorMessage = error.localizedDescription
                    }
                } else if response == .cancel {
                    errorMessage = "Save cancelled"
                }
                self?.completeSave(id: id, succeeded: succeeded, error: errorMessage)
            }
        }
    }

    private func completeSave(id: String, succeeded: Bool, error: String?) {
        let payload: [String: Any] = ["id": id, "ok": succeeded, "error": error ?? NSNull()]
        guard let json = try? JSONSerialization.data(withJSONObject: payload),
              let text = String(data: json, encoding: .utf8) else {
            return
        }
        webView.evaluateJavaScript("window.quickPresetNativeSaveComplete?.(\(text))", completionHandler: nil)
    }

    private func showFatalError(_ message: String) {
        let alert = NSAlert()
        alert.alertStyle = .critical
        alert.messageText = "QuickPreset could not open"
        alert.informativeText = message
        alert.runModal()
    }
}

@main
enum QuickPresetApplication {
    static func main() {
        let application = NSApplication.shared
        let delegate = AppDelegate()
        application.delegate = delegate
        application.run()
    }
}
