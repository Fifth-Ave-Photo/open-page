import SwiftUI
import WebKit

struct BookmarksView: View {
    @Environment(BrowserStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    var body: some View {
        NavigationStack {
            let items = store.bookmarks.filter { query.isEmpty || $0.title.localizedCaseInsensitiveContains(query) || $0.url.absoluteString.localizedCaseInsensitiveContains(query) }
            List {
                ForEach(items) { b in
                    Button { open(b.url) } label: {
                        HStack(spacing: 12) {
                            SiteIcon(url: b.url, size: 28)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(b.title).lineLimit(1).foregroundStyle(.primary)
                                Text(b.url.host() ?? "").font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    }
                    .contextMenu {
                        Button("Open in New Tab", systemImage: "plus.square") { store.newTab(url: b.url); dismiss() }
                        Button("Copy Link", systemImage: "link") { UIPasteboard.general.url = b.url }
                    }
                }
                .onDelete { idx in for i in idx { store.removeBookmark(items[i].id) } }
            }
            .overlay { if store.bookmarks.isEmpty { ContentUnavailableView("No Bookmarks", systemImage: "bookmark", description: Text("Tap ⋯ → Add Bookmark on any page.")) } }
            .searchable(text: $query)
            .navigationTitle("Bookmarks")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
    private func open(_ u: URL) {
        if let t = store.activeTab { store.update(t.id, url: u, title: nil); store.web.load(u, in: t.id) }
        dismiss()
    }
}

struct HistoryView: View {
    @Environment(BrowserStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var confirm = false
    var body: some View {
        NavigationStack {
            let items = store.history.filter { query.isEmpty || $0.title.localizedCaseInsensitiveContains(query) || $0.url.absoluteString.localizedCaseInsensitiveContains(query) }
            let days = Dictionary(grouping: items.prefix(1500)) { Calendar.current.startOfDay(for: $0.date) }.sorted { $0.key > $1.key }
            List {
                ForEach(days, id: \.key) { day in
                    Section(dayTitle(day.key)) {
                        ForEach(day.value) { h in
                            Button {
                                if let t = store.activeTab { store.update(t.id, url: h.url, title: nil); store.web.load(h.url, in: t.id) }
                                dismiss()
                            } label: {
                                HStack(spacing: 12) {
                                    SiteIcon(url: h.url, size: 28)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(h.title.isEmpty ? h.url.absoluteString : h.title).lineLimit(1).foregroundStyle(.primary)
                                        Text("\(h.url.host() ?? "") · \(h.date.formatted(date: .omitted, time: .shortened))").font(.caption).foregroundStyle(.secondary)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            .overlay { if store.history.isEmpty { ContentUnavailableView("No History", systemImage: "clock") } }
            .searchable(text: $query)
            .navigationTitle("History")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Clear", role: .destructive) { confirm = true }.disabled(store.history.isEmpty) }
                ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
            }
            .confirmationDialog("Clear all history?", isPresented: $confirm, titleVisibility: .visible) {
                Button("Clear History", role: .destructive) { store.clearHistory() }
            }
        }
    }
}

private func dayTitle(_ d: Date) -> String {
    if Calendar.current.isDateInToday(d) { return String(localized: "Today") }
    if Calendar.current.isDateInYesterday(d) { return String(localized: "Yesterday") }
    return d.formatted(date: .complete, time: .omitted)
}

struct SettingsView: View {
    @Environment(BrowserStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var confirmData = false
    var body: some View {
        @Bindable var store = store
        NavigationStack {
            Form {
                Section("Search") {
                    Picker("Search Engine", selection: $store.settings.searchEngine) {
                        ForEach(SearchEngine.allCases) { Text($0.name).tag($0) }
                    }
                }
                Section("Appearance") {
                    Picker("Theme", selection: $store.settings.theme) {
                        ForEach(AppTheme.allCases) { Text($0.name).tag($0) }
                    }
                }
                Section {
                    Toggle("Use Blocks", isOn: $store.settings.blocksEnabled)
                    if store.settings.blocksEnabled { NavigationLink("Edit Blocks") { BlocksEditorList() } }
                } header: { Text("Blocks") } footer: { Text("Blocks keep separate sets of tabs, like Work and Personal. Turn them off to see all your tabs together.") }
                Section {
                    Toggle("Page Shield", isOn: $store.settings.shield)
                    if !store.settings.allowedSites.isEmpty {
                        NavigationLink("Sites with Page Shield off (\(store.settings.allowedSites.count))") { AllowedSitesView() }
                    }
                } header: { Text("Privacy") } footer: {
                    Text(ContentBlocker.shared.list != nil ? LocalizedStringKey("On: over 50,000 ad and tracker rules from EasyList and EasyPrivacy.")
                         : ContentBlocker.shared.failed ? LocalizedStringKey("Page Shield couldn't load its rules.") : LocalizedStringKey("Getting Page Shield ready…"))
                }
                Section {
                    Picker("Translate Pages To", selection: $store.settings.translateTo) {
                        ForEach(Translator.languages, id: \.code) { Text($0.name).tag($0.code) }
                    }
                }
                Section {
                    Button("Clear History", role: .destructive) { store.clearHistory() }
                    Button("Clear Cookies and Website Data", role: .destructive) { confirmData = true }
                }
                Section("About") {
                    LabeledContent("Version", value: (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "")
                    Link("openpagebrowser.com", destination: URL(string: "https://openpagebrowser.com")!)
                    Button("Set Open Page as Default Browser") {
                        if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
                    }
                }
            }
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .confirmationDialog("This signs you out of websites.", isPresented: $confirmData, titleVisibility: .visible) {
                Button("Clear Website Data", role: .destructive) { Task { await WebPool.clearAllWebsiteData() } }
            }
        }
    }
}

struct AllowedSitesView: View {
    @Environment(BrowserStore.self) private var store
    var body: some View {
        List {
            ForEach(store.settings.allowedSites, id: \.self) { Text($0) }
                .onDelete { store.settings.allowedSites.remove(atOffsets: $0) }
        }
        .navigationTitle("Page Shield Off")
    }
}

/// Sheet wrapper for editing Blocks.
struct BlocksEditor: View {
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            BlocksEditorList()
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}

struct BlocksEditorList: View {
    @Environment(BrowserStore.self) private var store
    @State private var newName = ""
    var body: some View {
        List {
            Section {
                ForEach(store.blocks) { b in BlockRow(block: b) }
                    .onDelete { idx in for i in idx { store.deleteBlock(store.blocks[i].id) } }
            } footer: { Text("Deleting a Block moves its tabs into another Block. Nothing is closed.") }
            Section("New Block") {
                HStack {
                    TextField("Name", text: $newName)
                    Button("Add") {
                        let used = Set(store.blocks.map(\.color))
                        store.addBlock(name: newName.trimmingCharacters(in: .whitespaces), color: BlockColor.allCases.first { !used.contains($0) } ?? .gray)
                        newName = ""
                    }
                    .disabled(newName.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
        .navigationTitle("Blocks")
        .navigationBarTitleDisplayMode(.inline)
    }
}

private struct BlockRow: View {
    @Environment(BrowserStore.self) private var store
    let block: Block
    @State private var name = ""
    var body: some View {
        HStack(spacing: 12) {
            Menu {
                ForEach(BlockColor.allCases) { c in
                    Button { var b = block; b.color = c; store.updateBlock(b) } label: { Label(c.name, systemImage: c == block.color ? "checkmark.circle.fill" : "circle.fill") }
                }
            } label: { BlockDot(color: block.color.color, size: 16) }
            TextField("Name", text: $name, onCommit: { var b = block; b.name = name; store.updateBlock(b) })
            Text("\(store.tabs.filter { $0.blockId == block.id }.count) tabs").font(.caption).foregroundStyle(.secondary)
        }
        .onAppear { name = block.name }
        .onChange(of: name) { _, n in var b = block; b.name = n; if !n.trimmingCharacters(in: .whitespaces).isEmpty { store.updateBlock(b) } }
    }
}
