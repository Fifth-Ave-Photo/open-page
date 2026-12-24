import SwiftUI

/// What a new tab shows: the logo, a search box and your favorite sites.
struct StartPage: View {
    @Environment(BrowserStore.self) private var store
    let onSearch: () -> Void

    private var favorites: [(String, URL)] {
        if !store.bookmarks.isEmpty { return store.bookmarks.prefix(8).map { ($0.title, $0.url) } }
        return [("Wikipedia", "https://www.wikipedia.org"), ("DuckDuckGo", "https://duckduckgo.com"), (String(localized: "Maps"), "https://www.openstreetmap.org"),
                (String(localized: "Archive"), "https://archive.org"), (String(localized: "Books"), "https://www.gutenberg.org"), ("NASA", "https://www.nasa.gov"),
                (String(localized: "Weather"), "https://www.weather.gov"), ("Open Page", "https://openpagebrowser.com")]
            .map { ($0.0, URL(string: $0.1)!) }
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 28) {
                Spacer(minLength: 40)
                if store.isPrivate {
                    VStack(spacing: 10) {
                        Image(systemName: "eyeglasses").font(.system(size: 44)).foregroundStyle(.purple)
                        Text("Private Tab").font(.title2.bold())
                        Text("Pages you open here aren't saved to your history, and their cookies are deleted when you close your private tabs.")
                            .font(.subheadline).foregroundStyle(.secondary).multilineTextAlignment(.center).padding(.horizontal, 30)
                    }
                } else {
                    HStack(spacing: 12) {
                        Image("Logo").resizable().scaledToFit().frame(width: 48, height: 48).clipShape(RoundedRectangle(cornerRadius: 12))
                        Text("Open Page").font(.system(size: 34, weight: .bold))
                    }
                }
                Button(action: onSearch) {
                    HStack {
                        Image(systemName: "magnifyingglass")
                        Text("Search or enter address")
                        Spacer()
                    }
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 16).frame(height: 50)
                    .background(RoundedRectangle(cornerRadius: 16).fill(Color(.secondarySystemBackground)))
                }
                .buttonStyle(.plain)
                .padding(.horizontal, 20)

                if !store.isPrivate && !store.settings.widgets.isEmpty { StartWidgets() }

                if !store.isPrivate {
                    VStack(alignment: .leading, spacing: 14) {
                        Text(store.bookmarks.isEmpty ? LocalizedStringKey("Suggested") : LocalizedStringKey("Favorites")).font(.headline).padding(.horizontal, 24)
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 4), spacing: 18) {
                            ForEach(favorites, id: \.1) { f in
                                Button { open(f.1) } label: {
                                    VStack(spacing: 6) {
                                        SiteIcon(url: f.1, size: 56)
                                        Text(f.0).font(.caption).lineLimit(1).foregroundStyle(.primary)
                                    }
                                }.buttonStyle(.plain)
                            }
                        }
                        .padding(.horizontal, 16)
                    }
                    if store.settings.shield {
                        Label("Page Shield is blocking ads and trackers", systemImage: "shield.lefthalf.filled")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                }
            }
            .frame(maxWidth: 560)
            .frame(maxWidth: .infinity)
        }
    }

    private func open(_ u: URL) {
        guard let t = store.activeTab else { return }
        store.update(t.id, url: u, title: nil)
        store.web.load(u, in: t.id)
    }
}
