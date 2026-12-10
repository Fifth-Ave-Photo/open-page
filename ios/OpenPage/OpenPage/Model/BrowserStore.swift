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

    func openExternal(_ url: URL) {
        var u = url
        if url.scheme == "openpage", let c = URLComponents(url: url, resolvingAgainstBaseURL: false),
           let s = c.queryItems?.first(where: { $0.name == "url" })?.value, let target = URL(string: s) { u = target }
        newTab(url: u, privately: false)
    }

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
