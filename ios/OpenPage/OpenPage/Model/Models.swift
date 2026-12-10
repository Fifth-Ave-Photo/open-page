import SwiftUI

enum BlockColor: String, Codable, CaseIterable, Identifiable {
    case mint, blue, amber, rose, violet, gray
    var id: String { rawValue }
    var color: Color {
        switch self {
        case .mint: return .opAccent
        case .blue: return Color(red: 0.23, green: 0.51, blue: 0.96)
        case .amber: return Color(red: 0.96, green: 0.62, blue: 0.04)
        case .rose: return Color(red: 0.96, green: 0.25, blue: 0.37)
        case .violet: return Color(red: 0.55, green: 0.36, blue: 0.96)
        case .gray: return Color(red: 0.42, green: 0.45, blue: 0.50)
        }
    }
    var name: String { rawValue.capitalized }
}

struct Block: Identifiable, Codable, Hashable {
    var id = UUID()
    var name: String
    var color: BlockColor
}

struct TabState: Identifiable, Codable, Hashable {
    var id = UUID()
    var url: URL?
    var title: String = ""
    var blockId: UUID
    var pinned = false
    var lastActive = Date()

    var displayTitle: String {
        if !title.isEmpty { return title }
        return url?.host() ?? String(localized: "New Tab")
    }
}

struct Bookmark: Identifiable, Codable, Hashable {
    var id = UUID()
    var title: String
    var url: URL
    var added = Date()
}

struct HistoryEntry: Identifiable, Codable, Hashable {
    var id = UUID()
    var title: String
    var url: URL
    var date = Date()
}

enum SearchEngine: String, Codable, CaseIterable, Identifiable {
    case duckduckgo, google, bing, brave, startpage, ecosia
    var id: String { rawValue }
    var name: String {
        switch self {
        case .duckduckgo: return "DuckDuckGo"
        case .google: return "Google"
        case .bing: return "Bing"
        case .brave: return "Brave Search"
        case .startpage: return "Startpage"
        case .ecosia: return "Ecosia"
        }
    }
    func url(for query: String) -> URL {
        let q = query.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed.subtracting(CharacterSet(charactersIn: "&+=?#"))) ?? query
        let base: String
        switch self {
        case .duckduckgo: base = "https://duckduckgo.com/?q="
        case .google: base = "https://www.google.com/search?q="
        case .bing: base = "https://www.bing.com/search?q="
        case .brave: base = "https://search.brave.com/search?q="
        case .startpage: base = "https://www.startpage.com/do/search?q="
        case .ecosia: base = "https://www.ecosia.org/search?q="
        }
        return URL(string: base + q)!
    }
}

enum AppTheme: String, Codable, CaseIterable, Identifiable {
    case system, light, dark
    var id: String { rawValue }
    var name: LocalizedStringKey {
        switch self { case .system: return "Match System"; case .light: return "Light"; case .dark: return "Dark" }
    }
    var colorScheme: ColorScheme? {
        switch self { case .system: return nil; case .light: return .light; case .dark: return .dark }
    }
}

struct AppSettings: Codable, Equatable {
    var searchEngine: SearchEngine = .duckduckgo
    var shield = true
    var blocksEnabled = true
    var theme: AppTheme = .system
    var allowedSites: [String] = []          // sites where Page Shield is off
    var translateTo: String = Locale.preferredLanguages.first.map { String($0.prefix(2)) } ?? "en"
}

/// Turns what was typed in the address bar into a URL: a web address, or a search.
enum AddressParser {
    static func url(from text: String, engine: SearchEngine) -> URL {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if let u = URL(string: t), let s = u.scheme?.lowercased(), ["http", "https", "about", "data", "file"].contains(s) { return u }
        let looksLikeHost = !t.contains(" ") && (t.contains(".") || t.hasPrefix("localhost")) && !t.hasSuffix(".")
        if looksLikeHost, let u = URL(string: "https://" + t), u.host() != nil { return u }
        return engine.url(for: t)
    }
}
