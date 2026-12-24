import SwiftUI
import Observation

/// Everything the browser remembers: Blocks, tabs, bookmarks, history and settings.
/// Private tabs live only in memory and are never saved.
@MainActor @Observable
final class BrowserStore {
    var blocks: [Block] = []
    var tabs: [TabState] = []
    var privateTabs: [TabState] = []
    var activeBlockId: UUID
    var activeTabId: UUID?
    var activePrivateTabId: UUID?
    var isPrivate = false
    var bookmarks: [Bookmark] = []
    var history: [HistoryEntry] = []
    var requestedSheet: BrowserSheet?
    var closeOverlays = 0
    var debugTabQuery: String?
    var settings = AppSettings() { didSet { if settings != oldValue { scheduleSave(); onSettingsChange?() } } }

    @ObservationIgnored let web = WebPool()
    @ObservationIgnored var onSettingsChange: (() -> Void)?
    @ObservationIgnored private var saveTask: Task<Void, Never>?
    static let historyLimit = 5000

    private struct Saved: Codable {
        var blocks: [Block]; var tabs: [TabState]; var activeBlockId: UUID; var activeTabId: UUID?
        var bookmarks: [Bookmark]; var history: [HistoryEntry]; var settings: AppSettings
    }

    private static var fileURL: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("open-page-state.json")
    }

    init() {
        let personal = Block(name: String(localized: "Personal"), color: .mint)
        activeBlockId = personal.id
        if let data = try? Data(contentsOf: Self.fileURL), let s = try? JSONDecoder().decode(Saved.self, from: data), !s.blocks.isEmpty {
            blocks = s.blocks; tabs = s.tabs; activeBlockId = s.activeBlockId; activeTabId = s.activeTabId
            bookmarks = s.bookmarks; history = s.history; settings = s.settings
            if !blocks.contains(where: { $0.id == activeBlockId }) { activeBlockId = blocks[0].id }
        } else {
            blocks = [personal, Block(name: String(localized: "Work"), color: .blue)]
        }
        web.store = self
        if tabs.isEmpty { newTab() }
        if activeTab == nil { activeTabId = visibleTabs.first?.id }
    }

    // MARK: Saving
    func scheduleSave() {
        saveTask?.cancel()
        saveTask = Task { [weak self] in
            try? await Task.sleep(for: .seconds(1))
            guard !Task.isCancelled else { return }
            self?.saveNow()
        }
    }
    func saveNow() {
        let s = Saved(blocks: blocks, tabs: tabs, activeBlockId: activeBlockId, activeTabId: activeTabId,
                      bookmarks: bookmarks, history: history, settings: settings)
        if let data = try? JSONEncoder().encode(s) { try? data.write(to: Self.fileURL, options: .atomic) }
    }

    // MARK: Tabs
    /// The tabs the switcher shows: the current Block's (or all of them when Blocks are off), pinned first.
    var visibleTabs: [TabState] {
        if isPrivate { return privateTabs }
        let list = settings.blocksEnabled ? tabs.filter { $0.blockId == activeBlockId } : tabs
        return list.filter(\.pinned) + list.filter { !$0.pinned }
    }
    var activeTab: TabState? {
        if isPrivate { return privateTabs.first { $0.id == activePrivateTabId } }
        return tabs.first { $0.id == activeTabId }
    }
    var activeBlock: Block? { blocks.first { $0.id == activeBlockId } }

    @discardableResult
    func newTab(url: URL? = nil, select: Bool = true, privately: Bool? = nil) -> TabState {
        let priv = privately ?? isPrivate
        let t = TabState(url: url, blockId: activeBlockId)
        if priv {
            privateTabs.append(t)
            if select { isPrivate = true; activePrivateTabId = t.id }
        } else {
            tabs.append(t)
            if select { isPrivate = false; activeTabId = t.id }
            scheduleSave()
        }
        if let url { web.load(url, in: t.id) }
        return t
    }

    func select(_ id: UUID) {
        if let i = privateTabs.firstIndex(where: { $0.id == id }) {
            isPrivate = true; activePrivateTabId = id; privateTabs[i].lastActive = .now
        } else if let i = tabs.firstIndex(where: { $0.id == id }) {
            isPrivate = false; activeTabId = id; tabs[i].lastActive = .now
            if settings.blocksEnabled { activeBlockId = tabs[i].blockId }
            scheduleSave()
        }
    }

    func close(_ id: UUID) {
        web.discard(id)
        if let i = privateTabs.firstIndex(where: { $0.id == id }) {
            privateTabs.remove(at: i)
            if activePrivateTabId == id { activePrivateTabId = privateTabs.max(by: { $0.lastActive < $1.lastActive })?.id }
            if privateTabs.isEmpty { web.clearPrivateData() }
            return
        }
        guard let i = tabs.firstIndex(where: { $0.id == id }) else { return }
        tabs.remove(at: i)
        if activeTabId == id { activeTabId = visibleTabs.max(by: { $0.lastActive < $1.lastActive })?.id }
        if visibleTabs.isEmpty { newTab(select: activeTabId == nil) }
        scheduleSave()
    }

    func closeAll() {
        if isPrivate { for t in privateTabs { web.discard(t.id) }; privateTabs.removeAll(); activePrivateTabId = nil; web.clearPrivateData(); return }
        for t in visibleTabs where !t.pinned { close(t.id) }
    }

    func setPinned(_ id: UUID, _ pinned: Bool) {
        guard let i = tabs.firstIndex(where: { $0.id == id }) else { return }
        tabs[i].pinned = pinned; scheduleSave()
    }
    func unpinAll() {
        for t in visibleTabs where t.pinned { setPinned(t.id, false) }
    }
    func duplicate(_ id: UUID) {
        guard let t = (tabs + privateTabs).first(where: { $0.id == id }) else { return }
        newTab(url: t.url, privately: privateTabs.contains { $0.id == id })
    }
    func move(_ id: UUID, to block: UUID) {
        guard let i = tabs.firstIndex(where: { $0.id == id }) else { return }
        tabs[i].blockId = block
        if activeTabId == id { activeTabId = visibleTabs.first?.id }
        if visibleTabs.isEmpty { newTab(select: activeTabId == nil) }
        scheduleSave()
    }

    /// Called by the web view as pages load.
    func update(_ id: UUID, url: URL?, title: String?) {
        if let i = tabs.firstIndex(where: { $0.id == id }) {
            if let url { tabs[i].url = url }
            if let title, !title.isEmpty { tabs[i].title = title }
            scheduleSave()
        } else if let i = privateTabs.firstIndex(where: { $0.id == id }) {
            if let url { privateTabs[i].url = url }
            if let title, !title.isEmpty { privateTabs[i].title = title }
        }
    }

    /// openpage://open?url=…[&private=1] opens a page; http(s) links open in a new tab.
    func openExternal(_ url: URL) {
        guard url.scheme == "openpage" else { newTab(url: url, privately: false); return }
        let c = URLComponents(url: url, resolvingAgainstBaseURL: false)
        let q = { (n: String) in c?.queryItems?.first(where: { $0.name == n })?.value }
        switch url.host() {
        case "open":
            if let s = q("url"), let target = URL(string: s) { newTab(url: target, privately: q("private") == "1") }
        case "search":
            if let s = q("q") { newTab(url: settings.searchEngine.url(for: s), privately: false) }
        #if DEBUG
        case "test": runTest(url.lastPathComponent, q)
        #endif
        default: break
        }
    }

    #if DEBUG
    /// When launched with -uitest, walks through the main features on a timer so the build script
    /// can take screenshots of each one.
    func runTestSequence() {
        if ProcessInfo.processInfo.arguments.contains("-shots") { runScreenshotSequence(); return }
        if ProcessInfo.processInfo.arguments.contains("-features") { runFeatureSequence(); return }
        guard ProcessInfo.processInfo.arguments.contains("-uitest") else { return }
        log.notice("TEST sequence start")
        let steps: [(Double, () -> Void)] = [
            (3, { self.runTest("shield", { _ in nil }) }),
            (15, { self.newTab(url: URL(string: "https://es.wikipedia.org/wiki/Espa%C3%B1a")!, privately: false) }),
            (25, { self.runTest("translate", { _ in "en" }) }),
            (35, { self.newTab(url: URL(string: "https://example.com")!, privately: true) }),
            (41, { self.requestedSheet = .tabs }),
            (45, { self.requestedSheet = .settings }),
        ]
        for (t, f) in steps {
            Task { @MainActor in try? await Task.sleep(for: .seconds(t)); f() }
        }
    }

    /// App Store screenshots: the script launches a fresh install with -shots. At each screen the app
    /// writes the shot's name to Documents/shot-request.txt and waits until the script, after taking the
    /// screenshot, writes the same name to Documents/shot-done.txt.
    func runScreenshotSequence() {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let req = docs.appendingPathComponent("shot-request.txt"), done = docs.appendingPathComponent("shot-done.txt")
        try? FileManager.default.removeItem(at: done)
        let u = { (s: String) in URL(string: s)! }
        func shot(_ name: String) async {
            try? await Task.sleep(for: .seconds(1.5))
            try? name.write(to: req, atomically: true, encoding: .utf8)
            for _ in 0..<120 {
                try? await Task.sleep(for: .milliseconds(250))
                if (try? String(contentsOf: done, encoding: .utf8)) == name { return }
            }
        }
        func settle() async {
            try? await Task.sleep(for: .seconds(1))
            guard let t = activeTab else { return }
            let wt = web.tab(t.id)
            for _ in 0..<60 { if !wt.isLoading { break }; try? await Task.sleep(for: .milliseconds(250)) }
            // hide site-wide fundraising and notice banners so the page itself shows
            _ = try? await wt.webView.evaluateJavaScript("""
              (()=>{const s=document.createElement('style');s.textContent='#siteNotice,#centralNotice,.cn-banner,.frb,.frb-main,[class*="banner-container"],.mw-dismissable-notice{display:none!important}';document.head.appendChild(s);})()
              """)
            try? await Task.sleep(for: .seconds(2))
        }
        func open(_ s: String) { if let t = activeTab { update(t.id, url: u(s), title: nil); web.load(u(s), in: t.id) } }
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(3))
            await shot("1-start")
            open("https://en.wikipedia.org/wiki/Lighthouse"); await settle()
            await shot("2-browse")
            for s in ["https://en.wikipedia.org/wiki/Coffee", "https://en.wikipedia.org/wiki/Aurora", "https://www.openstreetmap.org/#map=13/40.7128/-74.0060"] {
                newTab(url: u(s)); await settle()
            }
            if let f = tabs.first { select(f.id) }
            try? await Task.sleep(for: .seconds(2))
            requestedSheet = .tabs; try? await Task.sleep(for: .seconds(2))
            await shot("3-tabs")
            debugTabQuery = "aur"; try? await Task.sleep(for: .seconds(1.5))
            await shot("4-search")
            debugTabQuery = nil; closeOverlays += 1; try? await Task.sleep(for: .seconds(1.5))
            newTab(url: u("https://es.wikipedia.org/wiki/Aurora_polar")); await settle()
            if let t = activeTab { web.tab(t.id).translate(to: "en") }
            try? await Task.sleep(for: .seconds(6))
            await shot("5-translate")
            newTab(privately: true); try? await Task.sleep(for: .seconds(1.5))
            await shot("6-private")
            if let f = tabs.first { select(f.id) }
            try? await Task.sleep(for: .seconds(1)); requestedSheet = .settings; try? await Task.sleep(for: .seconds(2))
            await shot("7-settings")
            try? "finished".write(to: req, atomically: true, encoding: .utf8)
        }
    }

    /// 1.1 features on a timer (one step every 5 s from launch) so a script can screenshot each: -features
    func runFeatureSequence() {
        let steps: [() -> Void] = [
            { self.closeOverlays += 1; self.newTab(privately: false); self.settings.widgets = StartWidget.allCases
              if self.settings.weatherPlace == nil { self.settings.weatherPlace = Place(name: "St. Petersburg, Florida, US", lat: 27.77, lon: -82.64) }
              self.settings.note = "Release 2.0.25\n[x] Sign Mac build\nUpdate website" },
            { self.settings.clockStyle = .analog; self.settings.weatherStyle = .forecast; self.settings.calendarStyle = .week; self.settings.notesStyle = .checklist },
            { self.settings.skin = .slick },
            { self.settings.skin = .slickNight; self.settings.clockStyle = .flip; self.settings.notesStyle = .sticky },
            { self.settings.skin = .slickRose; self.settings.clockStyle = .lcd; self.settings.weatherStyle = .big; self.settings.calendarStyle = .day; self.settings.notesStyle = .lined },
            { self.settings.skin = .none; self.settings.clockStyle = .minimal; self.settings.weatherStyle = .compact; self.settings.calendarStyle = .month },
            { self.requestedSheet = .ai },
            { self.closeOverlays += 1 },
            { self.requestedSheet = .settings },
        ]
        for (i, f) in steps.enumerated() { Task { @MainActor in try? await Task.sleep(for: .seconds(4 + 5 * Double(i))); f() } }
    }

    /// Hooks the build scripts use to check the app in the Simulator.
    private func runTest(_ name: String, _ q: (String) -> String?) {
        switch name {
        case "settings": requestedSheet = .settings
        case "ai": requestedSheet = .ai
        case "widgets": settings.widgets = StartWidget.allCases; if settings.weatherPlace == nil { settings.weatherPlace = Place(name: "St. Petersburg, Florida, US", lat: 27.77, lon: -82.64) }
        case "skin": settings.skin = Skin(rawValue: q("s") ?? "") ?? .slick
        case "style": if let c = q("clock").flatMap(ClockStyle.init) { settings.clockStyle = c }; if let n = q("notes").flatMap(NotesStyle.init) { settings.notesStyle = n }; if let w = q("weather").flatMap(WeatherStyle.init) { settings.weatherStyle = w }; if let c = q("calendar").flatMap(CalendarStyle.init) { settings.calendarStyle = c }
        case "close": closeOverlays += 1
        case "tabs": requestedSheet = .tabs
        case "translate":
            if let t = activeTab { web.tab(t.id).translate(to: q("to") ?? "en") }
        case "original":
            if let t = activeTab { web.tab(t.id).showOriginal() }
        case "shield":
            let t = newTab(privately: false)
            let page = """
            <!doctype html><meta name=viewport content="width=device-width"><title>Shield test</title><body style="font:20px -apple-system;padding:30px">
            <h2>Page Shield test</h2><p id=r>running…</p><script>
            const urls = ['https://securepubads.g.doubleclick.net/tag/js/gpt.js','https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js',
              'https://www.google-analytics.com/analytics.js','https://static.criteo.net/js/ld/publishertag.js','https://cdn.taboola.com/libtrc/loader.js'];
            const control = 'https://www.wikipedia.org/static/favicon/wikipedia.ico';
            let blocked = 0, loaded = 0, done = 0, ctl = 'pending';
            const fin = () => { if (++done === urls.length + 1) { const s = `blocked=${blocked} loaded=${loaded} control=${ctl}`; document.getElementById('r').textContent = s; document.title = 'shield ' + s; } };
            for (const u of urls) { const s = document.createElement('script'); s.src = u; s.onload = () => { loaded++; fin(); }; s.onerror = () => { blocked++; fin(); }; document.head.appendChild(s); }
            const i = new Image(); i.onload = () => { ctl = 'loaded'; fin(); }; i.onerror = () => { ctl = 'error'; fin(); }; i.src = control;
            </script>
            """
            let wt = web.tab(t.id)
            update(t.id, url: URL(string: "https://shield-test.openpagebrowser.com/"), title: "Shield test")
            ContentBlocker.shared.whenReady { [weak self] _ in
                guard let self else { return }
                self.web.applyShield(to: wt, for: URL(string: "https://shield-test.openpagebrowser.com/"))
                wt.webView.loadHTMLString(page, baseURL: URL(string: "https://shield-test.openpagebrowser.com/"))
                Task { @MainActor in
                    for _ in 0..<40 {
                        try? await Task.sleep(for: .milliseconds(500))
                        if let title = wt.webView.title, title.hasPrefix("shield ") { log.notice("TEST \(title, privacy: .public)"); return }
                    }
                    log.notice("TEST shield timed out")
                }
            }
        default: break
        }
    }
    #endif

    // MARK: Blocks
    func switchBlock(_ id: UUID) {
        isPrivate = false
        activeBlockId = id
        if activeTab?.blockId != id || !settings.blocksEnabled {
            activeTabId = tabs.filter { $0.blockId == id }.max(by: { $0.lastActive < $1.lastActive })?.id
        }
        if visibleTabs.isEmpty { newTab() }
        scheduleSave()
    }
    func addBlock(name: String, color: BlockColor) {
        let b = Block(name: name, color: color)
        blocks.append(b); switchBlock(b.id)
    }
    func updateBlock(_ b: Block) {
        if let i = blocks.firstIndex(where: { $0.id == b.id }) { blocks[i] = b; scheduleSave() }
    }
    /// Deleting a Block moves its tabs into the first remaining Block; nothing is closed.
    func deleteBlock(_ id: UUID) {
        guard blocks.count > 1, let i = blocks.firstIndex(where: { $0.id == id }) else { return }
        blocks.remove(at: i)
        let target = blocks[0].id
        for j in tabs.indices where tabs[j].blockId == id { tabs[j].blockId = target }
        if activeBlockId == id { switchBlock(target) }
        scheduleSave()
    }

    // MARK: Bookmarks & history
    func isBookmarked(_ url: URL?) -> Bool { guard let url else { return false }; return bookmarks.contains { $0.url == url } }
    func toggleBookmark(url: URL?, title: String) {
        guard let url else { return }
        if let i = bookmarks.firstIndex(where: { $0.url == url }) { bookmarks.remove(at: i) }
        else { bookmarks.insert(Bookmark(title: title.isEmpty ? (url.host() ?? url.absoluteString) : title, url: url), at: 0) }
        scheduleSave()
    }
    func removeBookmark(_ id: UUID) { bookmarks.removeAll { $0.id == id }; scheduleSave() }

    func addHistory(url: URL, title: String) {
        guard let s = url.scheme, s.hasPrefix("http") else { return }
        if let first = history.first, first.url == url { history[0].title = title; history[0].date = .now; scheduleSave(); return }
        history.insert(HistoryEntry(title: title, url: url), at: 0)
        if history.count > Self.historyLimit { history.removeLast(history.count - Self.historyLimit) }
        scheduleSave()
    }
    func clearHistory() { history.removeAll(); scheduleSave() }

    /// Address bar suggestions from bookmarks and history.
    func suggestions(for text: String) -> [(title: String, url: URL, bookmark: Bool)] {
        let q = text.lowercased().trimmingCharacters(in: .whitespaces)
        guard !q.isEmpty else { return [] }
        var seen = Set<URL>(), out: [(String, URL, Bool)] = []
        for b in bookmarks where b.title.lowercased().contains(q) || b.url.absoluteString.lowercased().contains(q) {
            if seen.insert(b.url).inserted { out.append((b.title, b.url, true)) }
        }
        for h in history where h.title.lowercased().contains(q) || h.url.absoluteString.lowercased().contains(q) {
            if seen.insert(h.url).inserted { out.append((h.title, h.url, false)) }
            if out.count >= 8 { break }
        }
        return Array(out.prefix(8)).map { (title: $0.0, url: $0.1, bookmark: $0.2) }
    }

    // MARK: Page Shield
    func shieldOn(for url: URL?) -> Bool {
        guard settings.shield else { return false }
        guard let h = url?.host()?.lowercased() else { return true }
        return !settings.allowedSites.contains { h == $0 || h.hasSuffix("." + $0) }
    }
    func setShield(_ on: Bool, for url: URL?) {
        guard var h = url?.host()?.lowercased() else { return }
        if h.hasPrefix("www.") { h.removeFirst(4) }
        if on { settings.allowedSites.removeAll { $0 == h || (url?.host()?.lowercased().hasSuffix("." + $0) ?? false) } }
        else if !settings.allowedSites.contains(h) { settings.allowedSites.append(h) }
    }
}
