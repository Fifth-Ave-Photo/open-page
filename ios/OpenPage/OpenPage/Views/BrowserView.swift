import SwiftUI
import WebKit

enum BrowserSheet: String, Identifiable {
    case bookmarks, history, settings, translate, blocks, tabs, ai, source
    var id: String { rawValue }
}

struct BrowserView: View {
    @Environment(BrowserStore.self) private var store
    @State private var showTabs = false
    @State private var editing = false
    @State private var sheet: BrowserSheet?

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                if let t = store.activeTab {
                    if t.url != nil {
                        PageView(tab: store.web.tab(t.id))
                            .id(t.id)
                    } else {
                        StartPage(onSearch: { editing = true })
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            if let t = store.activeTab {
                BottomBar(state: t, tab: store.web.tab(t.id), editing: $editing, showTabs: {
                    store.web.existing(t.id)?.takeSnapshot()
                    showTabs = true
                }, sheet: $sheet)
            }
        }
        .background(store.settings.skin == .none ? AnyShapeStyle(Color(.systemBackground)) : AnyShapeStyle(LinearGradient(colors: [store.settings.skin.tint.opacity(0.6), store.settings.skin.tint], startPoint: .top, endPoint: .bottom)))
        .overlay {
            if editing, let t = store.activeTab {
                AddressEditor(initial: t.url?.absoluteString ?? "", onDone: { editing = false }) { url in
                    store.update(t.id, url: url, title: nil)
                    store.web.load(url, in: t.id)
                    editing = false
                }
                .transition(.opacity)
            }
        }
        .animation(.easeOut(duration: 0.18), value: editing)
        .fullScreenCover(isPresented: $showTabs) { TabSwitcher() }
        .sheet(item: $sheet) { s in
            switch s {
            case .bookmarks: BookmarksView()
            case .history: HistoryView()
            case .settings: SettingsView()
            case .blocks: BlocksEditor()
            case .translate: if let t = store.activeTab { TranslateSheet(tab: store.web.tab(t.id)) }
            case .tabs: EmptyView()
            case .ai: AiSheet(tab: store.activeTab.map { store.web.tab($0.id) })
            case .source: if let t = store.activeTab { PageSourceView(tab: store.web.tab(t.id)) }
            }
        }
        .onAppear { store.onSettingsChange = { [weak store] in store?.web.reapplyShield() } }
        .onChange(of: store.requestedSheet) { _, s in
            guard let s else { return }
            store.requestedSheet = nil
            if s == .tabs { sheet = nil; showTabs = true; return }
            if showTabs {
                showTabs = false
                Task { try? await Task.sleep(for: .milliseconds(700)); sheet = s }
            } else { sheet = s }
        }
        .onChange(of: store.closeOverlays) { _, _ in showTabs = false; sheet = nil; editing = false }
    }
}

/// The page itself.
struct PageView: View {
    @ObservedObject var tab: WebTab
    var body: some View {
        WebViewContainer(webView: tab.webView)
            .ignoresSafeArea(.container, edges: .top)
    }
}

/// Safari-style bottom bar: address capsule on top, buttons below.
struct BottomBar: View {
    @Environment(BrowserStore.self) private var store
    let state: TabState
    @ObservedObject var tab: WebTab
    @Binding var editing: Bool
    let showTabs: () -> Void
    @Binding var sheet: BrowserSheet?

    private var accent: Color { store.isPrivate ? .purple : (store.settings.blocksEnabled ? (store.activeBlock?.color.color ?? .opAccent) : .opAccent) }

    var body: some View {
        VStack(spacing: 6) {
            addressCapsule
            HStack {
                bar("chevron.backward", enabled: tab.canGoBack) { tab.webView.goBack() }
                bar("chevron.forward", enabled: tab.canGoForward) { tab.webView.goForward() }
                if let u = state.url {
                    ShareLink(item: u) { Image(systemName: "square.and.arrow.up").frame(maxWidth: .infinity) }
                } else {
                    bar("square.and.arrow.up", enabled: false) {}
                }
                bar("book", enabled: true) { sheet = .bookmarks }
                Button(action: showTabs) {
                    ZStack {
                        RoundedRectangle(cornerRadius: 5).stroke(lineWidth: 1.8).frame(width: 22, height: 22)
                        Text("\(store.visibleTabs.count)").font(.system(size: 11, weight: .bold))
                    }.frame(maxWidth: .infinity)
                }
                .accessibilityLabel("Tabs")
                menu
            }
            .font(.system(size: 19))
            .frame(height: 40)
            .padding(.horizontal, 6)
        }
        .padding(.top, 8)
        .padding(.bottom, 2)
        .background(store.settings.skin == .none ? AnyShapeStyle(.bar) : AnyShapeStyle(.ultraThinMaterial))
    }

    private func bar(_ icon: String, enabled: Bool, _ action: @escaping () -> Void) -> some View {
        Button(action: action) { Image(systemName: icon).frame(maxWidth: .infinity) }.disabled(!enabled)
    }

    private var shieldOn: Bool { store.shieldOn(for: state.url) }

    private var addressCapsule: some View {
        HStack(spacing: 8) {
            if store.isPrivate {
                Image(systemName: "eyeglasses").foregroundStyle(.purple)
            } else if store.settings.blocksEnabled, let b = store.activeBlock {
                BlockDot(color: b.color.color)
            }
            Button { editing = true } label: {
                HStack(spacing: 6) {
                    if state.url?.scheme == "https" { Image(systemName: "lock.fill").font(.caption2).foregroundStyle(.secondary) }
                    Text(state.url?.host()?.replacingOccurrences(of: "www.", with: "") ?? String(localized: "Search or enter address"))
                        .lineLimit(1)
                        .foregroundStyle(state.url == nil ? .secondary : .primary)
                    if tab.translatedTo != nil { Image(systemName: "translate").font(.caption).foregroundStyle(accent) }
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(.plain)
            if state.url != nil {
                Button { if tab.isLoading { tab.webView.stopLoading() } else { tab.webView.reload() } } label: {
                    Image(systemName: tab.isLoading ? "xmark" : "arrow.clockwise").font(.system(size: 14, weight: .semibold))
                }
            }
        }
        .font(.system(size: 16, weight: .medium))
        .padding(.horizontal, 14)
        .frame(height: 44)
        .background(RoundedRectangle(cornerRadius: 14).fill(Color(.secondarySystemBackground)))
        .overlay(alignment: .bottom) {
            if tab.isLoading && tab.progress < 1 {
                GeometryReader { g in
                    Capsule().fill(accent).frame(width: g.size.width * max(0.05, tab.progress), height: 3)
                }
                .frame(height: 3).padding(.horizontal, 10)
            }
        }
        .padding(.horizontal, 12)
    }

    private var menu: some View {
        Menu {
            Button { store.newTab(privately: false) } label: { Label("New Tab", systemImage: "plus.square") }
            Button { store.newTab(privately: true) } label: { Label("New Private Tab", systemImage: "eyeglasses") }
            Divider()
            Button { sheet = .ai } label: { Label("AI Assistant", systemImage: "sparkles") }
            if state.url != nil {
                Button { store.toggleBookmark(url: state.url, title: state.displayTitle) } label: {
                    store.isBookmarked(state.url) ? Label("Remove Bookmark", systemImage: "bookmark.slash") : Label("Add Bookmark", systemImage: "bookmark")
                }
                Button { sheet = .translate } label: {
                    Label(tab.translatedTo == nil ? LocalizedStringKey("Translate Page") : LocalizedStringKey("Translation"), systemImage: "translate")
                }
                Button { tab.webView.findInteraction?.presentFindNavigator(showingReplace: false) } label: { Label("Find on Page", systemImage: "doc.text.magnifyingglass") }
                Button { sheet = .source } label: { Label("View Page Source", systemImage: "chevron.left.forwardslash.chevron.right") }
                Button { tab.setDesktopSite(!tab.desktopSite) } label: {
                    Label(tab.desktopSite ? LocalizedStringKey("Request Mobile Site") : LocalizedStringKey("Request Desktop Site"), systemImage: tab.desktopSite ? "iphone" : "desktopcomputer")
                }
                if store.settings.shield {
                    Button { store.setShield(!shieldOn, for: state.url); store.web.applyShield(to: tab, for: state.url); tab.webView.reload() } label: {
                        Label(shieldOn ? LocalizedStringKey("Turn Off Page Shield for This Site") : LocalizedStringKey("Turn On Page Shield for This Site"), systemImage: shieldOn ? "shield.slash" : "shield.lefthalf.filled")
                    }
                }
                Divider()
            }
            Button { sheet = .history } label: { Label("History", systemImage: "clock") }
            if store.settings.blocksEnabled && !store.isPrivate {
                Menu {
                    ForEach(store.blocks) { b in
                        Button { store.switchBlock(b.id) } label: {
                            if b.id == store.activeBlockId { Label(b.name, systemImage: "checkmark") } else { Text(b.name) }
                        }
                    }
                    Divider()
                    Button { sheet = .blocks } label: { Label("Edit Blocks…", systemImage: "square.stack.3d.up") }
                } label: { Label("Blocks", systemImage: "square.stack.3d.up") }
            }
            Button { sheet = .settings } label: { Label("Settings", systemImage: "gearshape") }
        } label: {
            Image(systemName: "ellipsis.circle").frame(maxWidth: .infinity)
        }
    }
}

/// Full-screen address entry with suggestions from bookmarks and history.
struct AddressEditor: View {
    @Environment(BrowserStore.self) private var store
    let initial: String
    let onDone: () -> Void
    let onGo: (URL) -> Void
    @State private var text = ""
    @FocusState private var focused: Bool

    var body: some View {
        VStack(spacing: 0) {
            List {
                if !text.isEmpty {
                    Button { go(text) } label: {
                        Label { Text(text).lineLimit(1) } icon: { Image(systemName: "magnifyingglass") }
                    }
                    ForEach(store.suggestions(for: text), id: \.url) { s in
                        Button { onGo(s.url) } label: {
                            HStack(spacing: 12) {
                                SiteIcon(url: s.url, size: 26)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(s.title.isEmpty ? s.url.absoluteString : s.title).lineLimit(1)
                                    Text(s.url.host() ?? "").font(.caption).foregroundStyle(.secondary).lineLimit(1)
                                }
                                Spacer()
                                if s.bookmark { Image(systemName: "bookmark.fill").font(.caption).foregroundStyle(.secondary) }
                            }
                        }
                        .foregroundStyle(.primary)
                    }
                } else if !store.bookmarks.isEmpty {
                    Section("Bookmarks") {
                        ForEach(store.bookmarks.prefix(8)) { b in
                            Button { onGo(b.url) } label: {
                                HStack(spacing: 12) { SiteIcon(url: b.url, size: 26); Text(b.title).lineLimit(1) }
                            }.foregroundStyle(.primary)
                        }
                    }
                }
            }
            .listStyle(.plain)
            .scrollDismissesKeyboard(.interactively)
            HStack(spacing: 10) {
                HStack {
                    Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                    TextField("Search or enter address", text: $text)
                        .focused($focused)
                        .keyboardType(.webSearch)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .submitLabel(.go)
                        .onSubmit { go(text) }
                    if !text.isEmpty { Button { text = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary) } }
                }
                .padding(.horizontal, 12).frame(height: 44)
                .background(RoundedRectangle(cornerRadius: 14).fill(Color(.secondarySystemBackground)))
                Button("Cancel", action: onDone)
            }
            .padding(12)
            .background(.bar)
        }
        .background(Color(.systemBackground))
        .onAppear { text = initial; focused = true }
    }

    private func go(_ s: String) {
        let t = s.trimmingCharacters(in: .whitespaces)
        guard !t.isEmpty else { return }
        onGo(AddressParser.url(from: t, engine: store.settings.searchEngine))
    }
}

/// Pick a language and translate the page; or put it back.
struct TranslateSheet: View {
    @Environment(BrowserStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var tab: WebTab
    var body: some View {
        NavigationStack {
            List {
                if tab.translatedTo != nil {
                    Section { Button { tab.showOriginal(); dismiss() } label: { Label("Show Original", systemImage: "arrow.uturn.backward") } }
                }
                Section("Translate to") {
                    ForEach(Translator.languages, id: \.code) { l in
                        Button {
                            store.settings.translateTo = l.code
                            tab.translate(to: l.code); dismiss()
                        } label: {
                            HStack { Text(l.name).foregroundStyle(.primary); Spacer(); if tab.translatedTo == l.code { Image(systemName: "checkmark") } }
                        }
                    }
                }
                Section { Text("The page's text is sent to Google Translate.").font(.footnote).foregroundStyle(.secondary) }
            }
            .navigationTitle("Translate Page")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }
}
