import Foundation

/// Weather from Open-Meteo (no account, no key). Only the chosen city's location is sent.
enum Weather {
    struct Day: Hashable { let date: String; let code: Int; let hi: Int; let lo: Int }
    struct Now: Equatable { let place: String; let unit: String; let temp: Int; let code: Int; let day: Bool; let hi: Int; let lo: Int; let days: [Day] }

    @MainActor private static var cache: (key: String, at: Date, now: Now)?

    static func unit(for u: TempUnit) -> String {
        switch u {
        case .c: return "c"
        case .f: return "f"
        case .auto: return ["US", "LR", "MM", "BS", "BZ", "KY", "PW"].contains(Locale.current.region?.identifier ?? "") ? "f" : "c"
        }
    }

    private static func json(_ s: String) async throws -> [String: Any] {
        guard let url = URL(string: s) else { throw URLError(.badURL) }
        var r = URLRequest(url: url, timeoutInterval: 10)
        r.setValue("OpenPage-iOS", forHTTPHeaderField: "User-Agent")
        let (data, resp) = try await URLSession.shared.data(for: r)
        guard (resp as? HTTPURLResponse)?.statusCode ?? 0 < 300 else { throw URLError(.badServerResponse) }
        return (try JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
    }

    @MainActor static func now(_ p: Place, _ u: TempUnit) async -> Now? {
        let unit = unit(for: u), key = "\(p.lat),\(p.lon),\(unit)"
        if let c = cache, c.key == key, Date().timeIntervalSince(c.at) < 20 * 60 { return c.now }
        do {
            let j = try await json("https://api.open-meteo.com/v1/forecast?latitude=\(p.lat)&longitude=\(p.lon)&current=temperature_2m,weather_code,is_day" +
                "&daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=5&timezone=auto&temperature_unit=" + (unit == "f" ? "fahrenheit" : "celsius"))
            guard let cur = j["current"] as? [String: Any], let d = j["daily"] as? [String: Any],
                  let times = d["time"] as? [String], let hi = d["temperature_2m_max"] as? [Double], let lo = d["temperature_2m_min"] as? [Double] else { return cache?.key == key ? cache?.now : nil }
            let codes = d["weather_code"] as? [Int] ?? []
            let days = (0..<min(5, times.count, hi.count, lo.count)).map { Day(date: times[$0], code: $0 < codes.count ? codes[$0] : 3, hi: Int(hi[$0].rounded()), lo: Int(lo[$0].rounded())) }
            let n = Now(place: p.name, unit: unit, temp: Int(((cur["temperature_2m"] as? Double) ?? 0).rounded()), code: cur["weather_code"] as? Int ?? 3,
                        day: (cur["is_day"] as? Int ?? 1) == 1, hi: days.first?.hi ?? 0, lo: days.first?.lo ?? 0, days: days)
            cache = (key, Date(), n)
            return n
        } catch { return cache?.key == key ? cache?.now : nil }
    }

    /// Looks up a city by name. Nil if nothing matched; throws if offline.
    static func findCity(_ name: String) async throws -> Place? {
        let q = name.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? name
        let lang = Locale.current.language.languageCode?.identifier ?? "en"
        let j = try await json("https://geocoding-api.open-meteo.com/v1/search?count=1&language=\(lang)&name=\(q)")
        guard let r = (j["results"] as? [[String: Any]])?.first, let lat = r["latitude"] as? Double, let lon = r["longitude"] as? Double else { return nil }
        let n = r["name"] as? String ?? name
        let admin = (r["admin1"] as? String).flatMap { $0 == n || $0.isEmpty ? nil : $0 }
        return Place(name: [n, admin, r["country_code"] as? String].compactMap { $0 }.joined(separator: ", "), lat: lat, lon: lon)
    }

    static func label(_ c: Int) -> String {
        switch c {
        case 0: return "Clear"; case 1, 2: return "Partly cloudy"; case 3: return "Cloudy"; case ...48: return "Fog"; case ...57: return "Drizzle"
        case ...67: return "Rain"; case ...77: return "Snow"; case ...82: return "Showers"; case ...86: return "Snow showers"; default: return "Thunderstorm"
        }
    }
    static func symbol(_ c: Int, day: Bool) -> String {
        switch c {
        case 0: return day ? "sun.max" : "moon.stars"
        case 1, 2: return day ? "cloud.sun" : "cloud.moon"
        case 3: return "cloud"
        case ...48: return "cloud.fog"
        case ...67, 80...82: return "cloud.rain"
        case ...77, 85, 86: return "cloud.snow"
        default: return "cloud.bolt.rain"
        }
    }
}
