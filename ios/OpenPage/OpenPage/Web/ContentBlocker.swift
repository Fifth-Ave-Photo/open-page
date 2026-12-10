import WebKit
import os

let log = Logger(subsystem: "com.openpage.browser.ios", category: "app")

/// Page Shield on iPhone: EasyList, EasyPrivacy and Open Page's own lists, compiled once into
/// WebKit's native content blocker (it runs inside WebKit, so pages load faster, not slower).
@MainActor
final class ContentBlocker {
    static let shared = ContentBlocker()
    private(set) var list: WKContentRuleList?
    private(set) var failed = false
    private var waiting: [(WKContentRuleList?) -> Void] = []
    private var started = false
    private let identifier = "openpage-shield"
    private var startedAt = Date()

    /// The version of the bundled rules, so an app update recompiles them.
    private var version: String {
        let v = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "0"
        let size = (try? FileManager.default.attributesOfItem(atPath: Bundle.main.path(forResource: "blocker", ofType: "json") ?? "")[.size] as? Int) ?? 0
        return "\(v)-\(size)"
    }

    func prepare() {
        guard !started else { return }
        started = true
        startedAt = .now
        let store = WKContentRuleListStore.default()!
        let key = "shield-version"
        let wanted = version
        if UserDefaults.standard.string(forKey: key) == wanted {
            store.lookUpContentRuleList(forIdentifier: identifier) { [weak self] list, _ in
                Task { @MainActor in
                    if let list { self?.finish(list) } else { self?.compile(store, wanted, key) }
                }
            }
        } else {
            compile(store, wanted, key)
        }
    }

    private func compile(_ store: WKContentRuleListStore, _ wanted: String, _ key: String) {
        guard let path = Bundle.main.path(forResource: "blocker", ofType: "json"),
              let json = try? String(contentsOfFile: path, encoding: .utf8) else { finish(nil); return }
        store.compileContentRuleList(forIdentifier: identifier, encodedContentRuleList: json) { [weak self] list, error in
            Task { @MainActor in
                if let error { log.error("Page Shield rules failed to compile: \(String(describing: error), privacy: .public)"); self?.failed = true }
                if list != nil { UserDefaults.standard.set(wanted, forKey: key) }
                self?.finish(list)
            }
        }
    }

    private func finish(_ l: WKContentRuleList?) {
        list = l
        log.notice("Page Shield \(l != nil ? "ready" : "unavailable", privacy: .public) after \(Date().timeIntervalSince(self.startedAt), privacy: .public)s")
        let w = waiting; waiting.removeAll()
        w.forEach { $0(l) }
    }

    /// Runs the callback with the rule list as soon as it is ready.
    func whenReady(_ f: @escaping (WKContentRuleList?) -> Void) {
        if let list { f(list) } else { waiting.append(f); prepare() }
    }
}
