import WebKit
import SwiftUI
import Combine

/// One live page: its WKWebView plus the state the toolbar shows.
@MainActor
final class WebTab: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate {
    let id: UUID
    let webView: WKWebView
    let isPrivate: Bool
    weak var pool: WebPool?

    @Published var url: URL?
    @Published var title = ""
    @Published var progress: Double = 0
    @Published var isLoading = false
    @Published var canGoBack = false
    @Published var canGoForward = false
    @Published var translatedTo: String?
    @Published var translating = false
    @Published var desktopSite = false
    @Published var snapshot: UIImage?

    private var observers: [NSKeyValueObservation] = []
    private var translateTimer: Task<Void, Never>?

    init(id: UUID, configuration: WKWebViewConfiguration, isPrivate: Bool) {
        self.id = id
        self.isPrivate = isPrivate
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.allowsLinkPreview = true
        webView.isFindInteractionEnabled = true
        webView.isInspectable = false   // follows Settings > Developer > Web Inspector (set by the pool)
        webView.scrollView.contentInsetAdjustmentBehavior = .always
        observers = [
            webView.observe(\.url, options: [.new]) { [weak self] w, _ in Task { @MainActor in self?.sync() } },
            webView.observe(\.title, options: [.new]) { [weak self] w, _ in Task { @MainActor in self?.sync() } },
            webView.observe(\.estimatedProgress, options: [.new]) { [weak self] w, _ in Task { @MainActor in self?.progress = w.estimatedProgress } },
            webView.observe(\.isLoading, options: [.new]) { [weak self] w, _ in Task { @MainActor in self?.isLoading = w.isLoading } },
            webView.observe(\.canGoBack, options: [.new]) { [weak self] w, _ in Task { @MainActor in self?.canGoBack = w.canGoBack } },
            webView.observe(\.canGoForward, options: [.new]) { [weak self] w, _ in Task { @MainActor in self?.canGoForward = w.canGoForward } },
        ]
    }

    private func sync() {
        url = webView.url
        title = webView.title ?? ""
        pool?.store?.update(id, url: webView.url, title: webView.title)
    }

    func load(_ u: URL) { webView.load(URLRequest(url: u)) }

    func takeSnapshot() {
        guard webView.window != nil, webView.bounds.width > 0 else { return }
        let cfg = WKSnapshotConfiguration()
        cfg.snapshotWidth = 360
        webView.takeSnapshot(with: cfg) { [weak self] img, _ in Task { @MainActor in if let img { self?.snapshot = img } } }
    }

    // MARK: Translate
    func translate(to lang: String) {
        translatedTo = lang; translating = true
        translateTimer?.cancel()
        Task {
            let ok = await Translator.translateNew(in: webView, to: lang)
            translating = false
            if !ok { translatedTo = nil; return }
            // keep translating text that appears later (infinite scroll, live pages)
            translateTimer = Task { [weak self] in
                while !Task.isCancelled {
                    try? await Task.sleep(for: .seconds(1.5))
                    guard let self, let l = self.translatedTo, !Task.isCancelled else { return }
                    await Translator.translateNew(in: self.webView, to: l)
                }
            }
        }
    }
    func showOriginal() {
        translateTimer?.cancel(); translatedTo = nil
        Task { await Translator.showOriginal(in: webView) }
    }

    func setDesktopSite(_ on: Bool) {
        desktopSite = on
        webView.customUserAgent = on ? "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15" : nil
        webView.reload()
    }

    // MARK: Navigation
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, preferences: WKWebpagePreferences) async -> (WKNavigationActionPolicy, WKWebpagePreferences) {
        preferences.preferredContentMode = desktopSite ? .desktop : .mobile
        guard let u = action.request.url, let scheme = u.scheme?.lowercased() else { return (.allow, preferences) }
        if ["http", "https", "about", "data", "blob", "file", "javascript"].contains(scheme) {
            if action.targetFrame?.isMainFrame ?? true { pool?.applyShield(to: self, for: u) }
            return (.allow, preferences)
        }
        // tel:, mailto:, maps, App Store links and other apps
        if await UIApplication.shared.canOpenURL(u) { await UIApplication.shared.open(u) }
        return (.cancel, preferences)
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        if translatedTo != nil { translateTimer?.cancel() }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        sync()
        if let u = webView.url, !isPrivate { pool?.store?.addHistory(url: u, title: webView.title ?? "") }
        if let l = translatedTo { translate(to: l) }
        takeSnapshot()
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { isLoading = false }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let e = error as NSError
        guard e.code != NSURLErrorCancelled, e.domain != "WebKitErrorDomain" || e.code != 102 else { return }
        let failing = (e.userInfo[NSURLErrorFailingURLStringErrorKey] as? String) ?? ""
        webView.loadHTMLString(ErrorPage.html(message: e.localizedDescription, url: failing), baseURL: URL(string: failing))
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

    /// Links that open a new window (target=_blank, window.open) open in a new tab.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = action.request.url { pool?.store?.newTab(url: u, privately: isPrivate) }
        return nil
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async {
        _ = await Alerts.show(message: message, host: frame.request.url?.host(), confirm: false)
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await Alerts.show(message: message, host: frame.request.url?.host(), confirm: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo) async -> String? {
        await Alerts.prompt(message: prompt, defaultText: defaultText ?? "")
    }
}

/// Holds the live pages, one per tab, created when a tab is first shown.
@MainActor
final class WebPool {
    weak var store: BrowserStore?
    private var tabs: [UUID: WebTab] = [:]
    private lazy var privateStore = WKWebsiteDataStore.nonPersistent()

    func tab(_ id: UUID) -> WebTab {
        if let t = tabs[id] { return t }
        let priv = store?.privateTabs.contains { $0.id == id } ?? false
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = priv ? privateStore : .default()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = .audio
        cfg.applicationNameForUserAgent = "Version/26.0 Mobile/15E148 Safari/604.1"
        cfg.defaultWebpagePreferences.allowsContentJavaScript = true
        cfg.upgradeKnownHostsToHTTPS = true
        let t = WebTab(id: id, configuration: cfg, isPrivate: priv)
        t.pool = self
        t.webView.isInspectable = store?.settings.webInspector ?? false
        tabs[id] = t
        ContentBlocker.shared.whenReady { [weak self, weak t] _ in
            guard let self, let t else { return }
            self.applyShield(to: t, for: t.webView.url)
        }
        if let state = (store?.tabs ?? []).first(where: { $0.id == id }) ?? store?.privateTabs.first(where: { $0.id == id }),
           let u = state.url, t.webView.url == nil {
            t.load(u)
        }
        return t
    }

    func existing(_ id: UUID) -> WebTab? { tabs[id] }

    func load(_ url: URL, in id: UUID) {
        let t = tab(id)
        applyShield(to: t, for: url)
        t.load(url)
    }

    func discard(_ id: UUID) {
        guard let t = tabs.removeValue(forKey: id) else { return }
        t.webView.stopLoading()
        t.webView.removeFromSuperview()
    }

    /// Turns the content blocker on or off for this tab, by site.
    func applyShield(to t: WebTab, for url: URL?) {
        guard let list = ContentBlocker.shared.list else { return }
        let ucc = t.webView.configuration.userContentController
        ucc.removeAllContentRuleLists()
        if store?.shieldOn(for: url) ?? true { ucc.add(list) }
    }

    func reapplyShield() {
        let inspect = store?.settings.webInspector ?? false
        for t in tabs.values { applyShield(to: t, for: t.webView.url); if t.webView.isInspectable != inspect { t.webView.isInspectable = inspect } }
    }

    func clearPrivateData() {
        let s = privateStore
        s.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast) {}
        privateStore = WKWebsiteDataStore.nonPersistent()
    }

    static func clearAllWebsiteData() async {
        await WKWebsiteDataStore.default().removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast)
    }
}

enum ErrorPage {
    static func html(message: String, url: String) -> String {
        let esc = { (s: String) in s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: "\"", with: "&quot;") }
        return """
        <!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Can't open page</title>
        <style>body{font:17px -apple-system,system-ui;margin:0;display:grid;place-items:center;min-height:90vh;color:#1f2328;background:#f6f8fa;text-align:center;padding:24px}
        @media(prefers-color-scheme:dark){body{background:#0d1117;color:#e6edf3}} h1{font-size:22px;margin:16px 0 8px} p{opacity:.7;margin:0 0 20px;word-break:break-word}
        a{display:inline-block;background:#34d399;color:#0d1117;padding:12px 22px;border-radius:12px;text-decoration:none;font-weight:600}</style>
        <div><div style="font-size:44px">🌐</div><h1>\(esc(String(localized: "Open Page can't open this page")))</h1><p>\(esc(message))</p><a href="\(esc(url))">\(esc(String(localized: "Try Again")))</a></div>
        """
    }
}
