import SwiftUI

@main
struct OpenPageApp: App {
    @State private var store = BrowserStore()
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            BrowserView()
                .environment(store)
                .tint(store.settings.skin == .none ? .opAccent : store.settings.skin.accent)
                .preferredColorScheme(store.settings.skin.colorScheme ?? store.settings.theme.colorScheme)
                .onOpenURL { url in store.openExternal(url) }
                .task {
                    ContentBlocker.shared.prepare()
                    #if DEBUG
                    store.runTestSequence()
                    #endif
                }
        }
        .onChange(of: phase) { _, p in if p != .active { store.saveNow() } }
    }
}

extension Color {
    static let opAccent = Color(red: 0.204, green: 0.827, blue: 0.600)   // #34D399
    static let opInk = Color(red: 0.051, green: 0.067, blue: 0.090)      // #0D1117
}
