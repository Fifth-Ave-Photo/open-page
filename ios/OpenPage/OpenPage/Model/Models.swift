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

/// Slick skins: a light, glassy look in seven colors (Night is the dark one). Same names as the desktop app.
enum Skin: String, Codable, CaseIterable, Identifiable {
    case none, slick, slickRose, slickMint, slickLilac, slickGold, slickSilver, slickNight
    var id: String { rawValue }
    var name: String {
        switch self {
        case .none: return "Default"; case .slick: return "Slick"; case .slickRose: return "Slick Rose"; case .slickMint: return "Slick Mint"
        case .slickLilac: return "Slick Lilac"; case .slickGold: return "Slick Gold"; case .slickSilver: return "Slick Silver"; case .slickNight: return "Slick Night"
        }
    }
    private static func rgb(_ h: UInt32) -> Color { Color(red: Double(h >> 16 & 255) / 255, green: Double(h >> 8 & 255) / 255, blue: Double(h & 255) / 255) }
    var accent: Color {
        switch self {
        case .none: return .opAccent; case .slick: return Self.rgb(0x2F7BF5); case .slickRose: return Self.rgb(0xE5487A); case .slickMint: return Self.rgb(0x14A88A)
        case .slickLilac: return Self.rgb(0x8B5CF6); case .slickGold: return Self.rgb(0xD08A12); case .slickSilver: return Self.rgb(0x5B6B80); case .slickNight: return Self.rgb(0x5AA2FF)
        }
    }
    /// The wash behind pages and bars.
    var tint: Color {
        switch self {
        case .none: return .clear; case .slick: return Self.rgb(0xE8F1FD); case .slickRose: return Self.rgb(0xFCEAF1); case .slickMint: return Self.rgb(0xE5F7F2)
        case .slickLilac: return Self.rgb(0xF0EBFE); case .slickGold: return Self.rgb(0xFBF2E1); case .slickSilver: return Self.rgb(0xEEF1F5); case .slickNight: return Self.rgb(0x14233A)
        }
    }
    var colorScheme: ColorScheme? { self == .none ? nil : (self == .slickNight ? .dark : .light) }
}

enum StartWidget: String, Codable, CaseIterable, Identifiable { case clock, weather, calendar, notes; var id: String { rawValue }; var name: String { rawValue.capitalized } }
enum ClockStyle: String, Codable, CaseIterable, Identifiable { case digital, analog, minimal, flip, lcd; var id: String { rawValue }
    var name: String { self == .lcd ? "LCD" : rawValue.capitalized } }
enum WeatherStyle: String, Codable, CaseIterable, Identifiable { case card, big, compact, forecast; var id: String { rawValue }
    var name: String { self == .forecast ? "5-day" : rawValue.capitalized } }
enum CalendarStyle: String, Codable, CaseIterable, Identifiable { case month, day, week; var id: String { rawValue }
    var name: String { self == .day ? "Today" : rawValue.capitalized } }
enum NotesStyle: String, Codable, CaseIterable, Identifiable { case plain, sticky, lined, checklist; var id: String { rawValue }
    var name: String { switch self { case .plain: return "Plain"; case .sticky: return "Sticky note"; case .lined: return "Lined paper"; case .checklist: return "Checklist" } } }
enum TempUnit: String, Codable, CaseIterable, Identifiable { case auto, c, f; var id: String { rawValue }
    var name: String { switch self { case .auto: return "Automatic"; case .c: return "°C"; case .f: return "°F" } } }
enum AiProvider: String, Codable, CaseIterable, Identifiable {
    case none, openai, anthropic, gemini, custom
    var id: String { rawValue }
    var name: String { switch self { case .none: return "Off"; case .openai: return "OpenAI"; case .anthropic: return "Anthropic (Claude)"; case .gemini: return "Google Gemini"; case .custom: return "Other (OpenAI-compatible)" } }
    var baseURL: String { switch self { case .openai: return "https://api.openai.com/v1"; case .anthropic: return "https://api.anthropic.com/v1"; case .gemini: return "https://generativelanguage.googleapis.com/v1beta"; default: return "" } }
    var keyLink: URL? { switch self { case .openai: return URL(string: "https://platform.openai.com/api-keys"); case .anthropic: return URL(string: "https://console.anthropic.com/settings/keys"); case .gemini: return URL(string: "https://aistudio.google.com/apikey"); default: return nil } }
}
struct Place: Codable, Equatable { var name: String; var lat: Double; var lon: Double }

struct AppSettings: Codable, Equatable {
    var searchEngine: SearchEngine = .duckduckgo
    var shield = true
    var blocksEnabled = true
    var theme: AppTheme = .system
    var allowedSites: [String] = []          // sites where Page Shield is off
    var translateTo: String = Locale.preferredLanguages.first.map { String($0.prefix(2)) } ?? "en"
    var skin: Skin = .none
    var widgets: [StartWidget] = []          // shown on the start page (new tab)
    var clockStyle: ClockStyle = .digital
    var weatherStyle: WeatherStyle = .card
    var calendarStyle: CalendarStyle = .month
    var notesStyle: NotesStyle = .plain
    var weatherPlace: Place?
    var tempUnit: TempUnit = .auto
    var note = ""                            // checklist items are lines; done ones start with "[x] "
    var aiProvider: AiProvider = .none       // the API key itself is kept in the Keychain
    var aiModel = ""
    var aiBaseURL = ""
    var webInspector = false                 // lets Safari on a Mac inspect pages (Develop menu)

    init() {}
    // Settings saved by older versions lack the newer keys, so every key is optional when reading.
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self), x = AppSettings()
        func v<T: Decodable>(_ k: CodingKeys, _ dflt: T) -> T { ((try? c.decodeIfPresent(T.self, forKey: k)) ?? nil) ?? dflt }
        searchEngine = v(.searchEngine, x.searchEngine); shield = v(.shield, x.shield); blocksEnabled = v(.blocksEnabled, x.blocksEnabled)
        theme = v(.theme, x.theme); allowedSites = v(.allowedSites, x.allowedSites); translateTo = v(.translateTo, x.translateTo)
        skin = v(.skin, x.skin); widgets = v(.widgets, x.widgets); clockStyle = v(.clockStyle, x.clockStyle); weatherStyle = v(.weatherStyle, x.weatherStyle)
        calendarStyle = v(.calendarStyle, x.calendarStyle); notesStyle = v(.notesStyle, x.notesStyle)
        weatherPlace = (try? c.decodeIfPresent(Place.self, forKey: .weatherPlace)) ?? nil
        tempUnit = v(.tempUnit, x.tempUnit); note = v(.note, x.note); aiProvider = v(.aiProvider, x.aiProvider)
        aiModel = v(.aiModel, x.aiModel); aiBaseURL = v(.aiBaseURL, x.aiBaseURL); webInspector = v(.webInspector, x.webInspector)
    }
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
